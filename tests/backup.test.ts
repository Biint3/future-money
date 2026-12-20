import { describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/engine';
import { backupName, backupText, mergeTrack, parseBackup } from '../src/ui/backup';
import { sanitizeInputs } from '../src/ui/schema';
import { BASE, emptyScenarios, type ScenarioState } from '../src/ui/scenarios';
import type { CheckIn, SavedPlan, Track } from '../src/ui/tracking';

const ci = (id: string, date: string, cash: number): CheckIn => ({ id, date, cash, ask: 0, depot: 0, pension: 0, home: 0, debt: 0, things: 0, note: '' });
const plan = (id: string, savedOn: string): SavedPlan => ({ id, name: id, savedOn, start: savedOn, nw: [1, 2], inputs: { ...DEFAULTS } });
const san = (x: unknown) => sanitizeInputs(x);

describe('backup', () => {
  it('round-trips inputs, scenarios, settings and tracking', () => {
    const track: Track = { checkins: [ci('a', '2026-01-01', 5)], plans: [plan('p', '2026-01-01')] };
    const inp = { ...DEFAULTS, salary: 612_345 };
    const scen: ScenarioState = { list: [{ id: 's1', name: 'Retire at 60', changes: { retireAge: 60 } }], active: 's1', compare: [BASE] };
    const b = parseBackup(backupText({ cur: 'DKK', real: false, inp, scen, track }, '2026-12-06'), san);
    if ('error' in b) throw new Error(b.error);
    expect(b.scen).toEqual(scen);
    // a file written before scenarios existed has none: the ones here are kept
    const old = parseBackup(JSON.stringify({ app: 'future-money', v: 1, inp, track }), san);
    if ('error' in old) throw new Error(old.error);
    expect(old.scen).toBeNull();
    expect(b.cur).toBe('DKK'); expect(b.real).toBe(false); expect(b.inp.salary).toBe(612_345);
    expect(b.track.checkins).toHaveLength(1); expect(b.track.plans[0].id).toBe('p'); expect(b.exported).toBe('2026-12-06');
    expect(backupName('2026-12-06')).toBe('future-money-2026-12-06.json');
  });
  it('accepts a bare inputs object', () => {
    const b = parseBackup(JSON.stringify({ salary: 500_000, birthDate: '1990-05-01' }), san);
    if ('error' in b) throw new Error(b.error);
    expect(b.inp.salary).toBe(500_000); expect(b.track.checkins).toEqual([]); expect(b.scen).toBeNull();
  });
  it('refuses what it cannot read', () => {
    expect(parseBackup('not json', san)).toHaveProperty('error');
    expect(parseBackup('[1,2]', san)).toHaveProperty('error');
    expect(parseBackup(JSON.stringify({ app: 'other', inp: {} }), san)).toHaveProperty('error');
    expect(parseBackup(JSON.stringify({ app: 'future-money', v: 99, inp: {} }), san)).toHaveProperty('error');
    expect(parseBackup(JSON.stringify({ hello: 1 }), san)).toHaveProperty('error');
  });
  it('merges check-ins by date and plans by id, keeping the 10 newest plans', () => {
    const here: Track = { checkins: [ci('a', '2026-01-01', 5), ci('b', '2026-02-01', 6)], plans: [plan('p1', '2026-01-01')] };
    const file: Track = { checkins: [ci('c', '2026-02-01', 9), ci('d', '2025-06-01', 1)], plans: [plan('p1', '2026-01-01'), plan('p2', '2026-03-01')] };
    const m = mergeTrack(here, file);
    expect(m.checkins.map(c => [c.date, c.cash])).toEqual([['2025-06-01', 1], ['2026-01-01', 5], ['2026-02-01', 9]]);
    expect(m.plans.map(p => p.id)).toEqual(['p1', 'p2']);
    const many: Track = { checkins: [], plans: Array.from({ length: 10 }, (_, k) => plan(`h${k}`, `2026-0${1 + (k % 9)}-0${1 + (k % 9)}`)) };
    const m2 = mergeTrack(many, { checkins: [], plans: [plan('new', '2026-11-30')] });
    expect(m2.plans).toHaveLength(10); expect(m2.plans.some(p => p.id === 'new')).toBe(true);
  });
});
