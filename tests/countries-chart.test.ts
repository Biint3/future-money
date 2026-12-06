import { describe, expect, it } from 'vitest';
import { CAREER_DEFAULTS, DEFAULTS, run, type Inputs } from '../src/engine';
import { countryStretches, placeLabels } from '../src/ui/charts/netWorth';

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

describe('milestone labels on the net worth chart', () => {
  it('a label moves up only where it would cover another label, a point or a taken box; left out where none fits', () => {
    // 100 px wide, points at the same height (y 200: dots at 195–205, a label at 172–192). Far apart, both stay.
    const at = (x: number, right = false, y = 200) => ({ x, y, w: 100, right });
    expect(placeLabels([at(100), at(300, true)])).toEqual([0, 0]);
    // 50 px apart, each label would touch the other's dot: the first goes up 24 (148–168), the second 48 (124–144);
    // a third 50 px on finds no room: left out
    expect(placeLabels([at(100), at(150)])).toEqual([-24, -48]);
    expect(placeLabels([at(100), at(150), at(200)])).toEqual([-24, -48, null]);
    // a point 66 px lower: its label (238–258) clears the first (172–192)
    expect(placeLabels([at(100), at(120, true, 266)])).toEqual([0, 0]);
    // a dot (115–125 at 195–205) under the first label (192–212): it goes up to 168–188, the second's label above it
    expect(placeLabels([at(100, false, 220), at(120, false, 200)])).toEqual([-24, -48]);
    // near the top (y 40: a label at 12–32): a second label over the first (100–200 against 50–150) has no room above
    expect(placeLabels([at(100, false, 40), at(200, true, 40)])).toEqual([0, null]);
    // an event number over 90–130 at 0–60 takes every place of a label at y 80
    expect(placeLabels([at(100, false, 80)], [[90, 130, 0, 60]])).toEqual([null]);
  });
});
