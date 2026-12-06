import { describe, expect, it } from 'vitest';
import { DEFAULTS, HOME_DEFAULTS, type Home, type Inputs } from '../src/engine';
import { adoptChange, applyScenario, type Changes, type ScenarioState } from '../src/ui/scenarios';

const owned = (id: string, name: string, price: number, debt: number): Home => ({ ...HOME_DEFAULTS, id, name, ownedNow: true, price, mortgageDebt: debt, bankDebt: 0 });
const later = (id: string, name: string, price: number): Home => ({ ...HOME_DEFAULTS, id, name, ownedNow: false, price, buyDate: '2030-06-01' });
const base = (): Inputs => ({
  ...DEFAULTS, startDate: '2026-12-06', cash: 100_000, retireAge: 65, living: 20_000,
  homes: [owned('h1', 'Flat', 3_000_000, 2_000_000), later('h2', 'House', 6_000_000)], children: ['2020-04-01', '2028-01-01'], career: [],
});
const two = (a: Changes, b: Changes): ScenarioState => ({
  list: [{ id: 's1', name: 'Retire at 60', changes: a }, { id: 's2', name: 'Other', changes: b }], active: 's1', compare: [],
});
const plan = (B: Inputs, st: ScenarioState, id: string) => applyScenario(B, st.list.find(s => s.id === id));

describe('"Use in baseline": one change of a scenario becomes the baseline\'s', () => {
  it('a plain input: the baseline takes it, the scenario keeps its other changes, its plan is unchanged', () => {
    const B = base(), st = two({ retireAge: 60, living: 25_000 }, {});
    const before = plan(B, st, 's1');
    const r = adoptChange(B, st, 's1', { kind: 'input', key: 'retireAge' })!;
    expect(r.base.retireAge).toBe(60);
    expect(r.base.living).toBe(20_000);
    expect(r.st.list[0].changes).toEqual({ living: 25_000 });
    expect(plan(r.base, r.st, 's1')).toEqual(before);
  });

  it('another scenario that does not change it follows the baseline; one that does keeps its own', () => {
    const B = base();
    let r = adoptChange(B, two({ retireAge: 60 }, {}), 's1', { kind: 'input', key: 'retireAge' })!;
    expect(plan(r.base, r.st, 's2').retireAge).toBe(60);
    r = adoptChange(B, two({ retireAge: 60 }, { retireAge: 70 }), 's1', { kind: 'input', key: 'retireAge' })!;
    expect(plan(r.base, r.st, 's2').retireAge).toBe(70);
  });

  it('one field of a home: only that field moves to the baseline', () => {
    const B = base(), st = two({ homes: { edit: { h2: { price: 5_000_000, buyDate: '2031-01-01' } } } }, {});
    const before = plan(B, st, 's1');
    const r = adoptChange(B, st, 's1', { kind: 'item', list: 'homes', id: 'h2', field: 'price' })!;
    const h2 = r.base.homes.find(h => h.id === 'h2')!;
    expect(h2.price).toBe(5_000_000);
    expect(h2.buyDate).toBe('2030-06-01');
    expect(r.st.list[0].changes).toEqual({ homes: { edit: { h2: { buyDate: '2031-01-01' } } } });
    expect(plan(r.base, r.st, 's1')).toEqual(before);
  });

  it('a home the scenario adds joins the baseline, and one it leaves out leaves it', () => {
    const B = base(), extra = later('h3', 'Cabin', 1_000_000);
    let r = adoptChange(B, two({ homes: { add: [extra] } }, {}), 's1', { kind: 'item', list: 'homes', id: 'h3' })!;
    expect(r.base.homes.map(h => h.id)).toEqual(['h1', 'h2', 'h3']);
    expect(r.st.list[0].changes).toEqual({});
    expect(plan(r.base, r.st, 's2').homes.map(h => h.id)).toEqual(['h1', 'h2', 'h3']);
    r = adoptChange(B, two({ homes: { remove: ['h2'] } }, {}), 's1', { kind: 'item', list: 'homes', id: 'h2' })!;
    expect(r.base.homes.map(h => h.id)).toEqual(['h1']);
    expect(r.st.list[0].changes).toEqual({});
  });

  it('a planned child added or left out', () => {
    const B = base();
    let r = adoptChange(B, two({ children: { add: ['2030-05-01'] } }, {}), 's1', { kind: 'child', date: '2030-05-01' })!;
    expect(r.base.children).toEqual(['2020-04-01', '2028-01-01', '2030-05-01']);
    expect(r.st.list[0].changes).toEqual({});
    r = adoptChange(B, two({ children: { remove: ['2028-01-01'] } }, {}), 's1', { kind: 'child', date: '2028-01-01' })!;
    expect(r.base.children).toEqual(['2020-04-01']);
  });

  it('nothing to adopt, a shared input or an unknown scenario: null', () => {
    const B = base();
    expect(adoptChange(B, two({}, {}), 's1', { kind: 'input', key: 'retireAge' })?.base.retireAge).toBe(65);
    expect(adoptChange(B, two({}, {}), 's9', { kind: 'input', key: 'retireAge' })).toBeNull();
    expect(adoptChange(B, two({}, {}), 's1', { kind: 'input', key: 'cash' })).toBeNull();
    expect(adoptChange(B, two({}, {}), 's1', { kind: 'child', date: '2028-01-01' })).toBeNull();
    expect(adoptChange(B, two({}, {}), 's1', { kind: 'item', list: 'homes', id: 'h1' })).toBeNull();
  });
});
