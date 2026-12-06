import { describe, expect, it } from 'vitest';
import { DEFAULTS, HOME_DEFAULTS, run, type Home, type Inputs } from '../src/engine';
import { sanitizeSaved } from '../src/ui/state';
import {
  BASE, MAX_COMPARE, MAX_SCENARIOS, NAME_MAX, activeInputs, addScenario, applyScenario, changedKeys, commitEdit, copyName,
  deleteScenario, diffInputs, emptyScenarios, homesWithToday, marketChanges, renameScenario, revertInput, sanitizeScenarios,
  scenarioFromPlan, setActive, shownPlans, toggleCompare, uniqueName, type ScenarioState,
} from '../src/ui/scenarios';

const owned = (name: string, price: number, debt: number): Home => ({ ...HOME_DEFAULTS, name, ownedNow: true, price, mortgageDebt: debt, bankDebt: 0 });
const later = (name: string, price: number): Home => ({ ...HOME_DEFAULTS, name, ownedNow: false, price, buyDate: '2030-06-01' });
const base = (): Inputs => ({
  ...DEFAULTS, startDate: '2026-12-06', cash: 100_000, ask: 50_000, retireAge: 65, living: 20_000,
  homes: [owned('Flat', 3_000_000, 2_000_000)], children: ['2020-04-01'], career: [],
});
const st1 = (changes: Partial<Inputs>): ScenarioState => ({ list: [{ id: 's1', name: 'Retire at 60', changes }], active: 's1', compare: [] });

describe('a scenario is the baseline plus its changes', () => {
  it('runs with its changes and the baseline everywhere else', () => {
    const B = base(), I = applyScenario(B, st1({ retireAge: 60 }).list[0]);
    expect(I.retireAge).toBe(60);
    expect(I.living).toBe(20_000);
    expect(I).not.toBe(B);
    expect(applyScenario(B, undefined)).toEqual(B);
  });

  it('a change to the baseline reaches every scenario that did not change that input', () => {
    const st = st1({ retireAge: 60 });
    const B2 = { ...base(), living: 25_000, retireAge: 67 };
    expect(activeInputs(B2, st).living).toBe(25_000);
    expect(activeInputs(B2, st).retireAge).toBe(60);
  });

  it('today always comes from the baseline: start date, birth date and balances', () => {
    const B = base();
    const I = applyScenario(B, { id: 'x', name: 'x', changes: { cash: 1, ask: 2, startDate: '2030-01-01', birthDate: '1950-01-01', eurDkk: 9 } });
    expect([I.cash, I.ask, I.startDate, I.birthDate, I.eurDkk]).toEqual([B.cash, B.ask, B.startDate, B.birthDate, B.eurDkk]);
  });

  it("the partner's birth date and pension are today's facts only when the baseline has a partner", () => {
    const noPartner = base();
    const add = applyScenario(noPartner, { id: 'x', name: 'x', changes: { partner: true, partnerBirth: '1992-02-02', partnerPension: 300_000 } });
    expect([add.partner, add.partnerBirth, add.partnerPension]).toEqual([true, '1992-02-02', 300_000]);
    const withPartner = { ...base(), partner: true, partnerBirth: '1993-03-03', partnerPension: 100_000 };
    const keep = applyScenario(withPartner, { id: 'x', name: 'x', changes: { partnerBirth: '1992-02-02', partnerPension: 300_000 } });
    expect([keep.partnerBirth, keep.partnerPension]).toEqual(['1993-03-03', 100_000]);
  });

  it("homes owned today keep the baseline's value and loans; the scenario's future choices stay", () => {
    // the scenario sells the flat in 2035 and buys a house; the baseline's flat is now worth 3,2 M with 1,9 M owed
    const B = { ...base(), homes: [{ ...owned('Flat', 3_200_000, 1_900_000), appreciation: 0.02 }] };
    const scen = [{ ...owned('Flat', 3_000_000, 2_000_000), sell: true, sellDate: '2035-01-01', appreciation: 0.03 }, later('House', 6_000_000)];
    const I = applyScenario(B, { id: 'x', name: 'x', changes: { homes: scen } });
    expect(I.homes.map(h => [h.name, h.price, h.mortgageDebt])).toEqual([['Flat', 3_200_000, 1_900_000], ['House', 6_000_000, 0]]);
    expect([I.homes[0].sell, I.homes[0].sellDate, I.homes[0].appreciation]).toEqual([true, '2035-01-01', 0.03]);
  });

  it('a scenario cannot drop or invent a home owned today', () => {
    const now = [owned('A', 1, 0), owned('B', 2, 0)];
    // scenario lost B and invented C owned today: B comes back at the end, C goes
    const out = homesWithToday([...now], [owned('A', 9, 9), later('New', 5)]);
    expect(out.map(h => [h.name, h.price])).toEqual([['A', 1], ['New', 5], ['B', 2]]);
    expect(homesWithToday([owned('A', 1, 0)], [owned('A', 1, 0), owned('C', 3, 0)]).map(h => h.name)).toEqual(['A']);
  });

  it("children already born come from the baseline, planned ones from the scenario", () => {
    const B = base(); // born 2020-04-01; today 2026-12-06
    const I = applyScenario(B, { id: 'x', name: 'x', changes: { children: ['2028-05-01'] } });
    expect(I.children).toEqual(['2020-04-01', '2028-05-01']);
  });

  it('the plan it builds runs like any other', () => {
    const B = base();
    const a = run(B), b = run(applyScenario(B, st1({ living: 30_000 }).list[0]));
    expect(b.years.at(-1)!.netWorth).toBeLessThan(a.years.at(-1)!.netWorth);
  });
});

describe('editing a scenario keeps only what differs from the baseline', () => {
  it('records the inputs that differ and ignores those of today', () => {
    const B = base();
    expect(diffInputs(B, { ...B, retireAge: 60, living: 18_000, cash: 1 })).toEqual({ retireAge: 60, living: 18_000 });
    expect(diffInputs(B, B)).toEqual({});
  });

  it("changing only today's facts of a home owned today is no change; a future choice is", () => {
    const B = base();
    expect(diffInputs(B, { ...B, homes: [{ ...B.homes[0], price: 1 }] })).toEqual({});
    const sold = [{ ...B.homes[0], sell: true }];
    expect(diffInputs(B, { ...B, homes: sold })).toEqual({ homes: sold });
  });

  it('on the baseline an edit replaces the inputs; on a scenario it becomes its changes', () => {
    const B = base();
    const onBase = commitEdit(B, { ...st1({}), active: BASE }, { ...B, living: 1 });
    expect(onBase.base.living).toBe(1);
    const st = st1({ retireAge: 60 });
    const r = commitEdit(B, st, { ...activeInputs(B, st), living: 18_000 });
    expect(r.base).toBe(B);
    expect(r.st.list[0].changes).toEqual({ retireAge: 60, living: 18_000 });
    // setting an input back to the baseline's value removes that change
    const back = commitEdit(B, r.st, { ...activeInputs(B, r.st), retireAge: 65 });
    expect(back.st.list[0].changes).toEqual({ living: 18_000 });
  });

  it('counts real changes and flags changed market assumptions', () => {
    const B = base();
    const s = { id: 'x', name: 'x', changes: { retireAge: 60, living: B.living, eqReturn: 0.04, cash: 5 } };
    expect(changedKeys(B, s)).toEqual(['retireAge', 'eqReturn']);
    expect(marketChanges(B, s)).toEqual(['eqReturn']);
  });

  it('reverts one input to the baseline', () => {
    const st = revertInput(st1({ retireAge: 60, living: 1 }), 's1', 'retireAge');
    expect(st.list[0].changes).toEqual({ living: 1 });
  });
});

describe('the list of scenarios', () => {
  it('a new scenario starts as the baseline or a copy, and becomes active', () => {
    let st = addScenario(emptyScenarios(), 'a', 'Retire at 60')!;
    expect(st.active).toBe('a');
    expect(st.list[0]).toEqual({ id: 'a', name: 'Retire at 60', changes: {} });
    st = { ...st, list: [{ ...st.list[0], changes: { retireAge: 60 } }] };
    st = addScenario(st, 'b', copyName(st, 'a'), 'a')!;
    expect(st.list[1]).toEqual({ id: 'b', name: 'Copy of Retire at 60', changes: { retireAge: 60 } });
    st.list[1].changes.retireAge = 55; // a copy, not shared
    expect(st.list[0].changes.retireAge).toBe(60);
  });

  it(`keeps at most ${MAX_SCENARIOS} scenarios besides the baseline`, () => {
    let st = emptyScenarios();
    for (let k = 0; k < MAX_SCENARIOS; k++) st = addScenario(st, `s${k}`, 'S')!;
    expect(st.list.map(s => s.name)).toEqual(['S', 'S (2)', 'S (3)', 'S (4)', 'S (5)', 'S (6)', 'S (7)', 'S (8)']);
    expect(addScenario(st, 'one-more', 'S')).toBeNull();
    expect(addScenario(emptyScenarios(), BASE, 'x')).toBeNull();
  });

  it('names are unique, trimmed, never "Baseline", and empty renames keep the name', () => {
    const st = addScenario(emptyScenarios(), 'a', '  Big   home ')!;
    expect(st.list[0].name).toBe('Big home');
    expect(uniqueName(st, 'big HOME')).toBe('big HOME (2)');
    expect(uniqueName(st, 'baseline')).toBe('baseline (2)');
    expect(uniqueName(st, '')).toBe('Scenario 2');
    expect(uniqueName(st, 'x'.repeat(60))).toHaveLength(NAME_MAX);
    expect(renameScenario(st, 'a', 'Big home').list[0].name).toBe('Big home'); // its own name is free
    expect(renameScenario(st, 'a', '  ').list[0].name).toBe('Big home');
  });

  it('a saved plan becomes a scenario of what it changes', () => {
    const B = base();
    const st = scenarioFromPlan(emptyScenarios(), B, 'p', 'Plan of 01.06.2026', { ...B, retireAge: 62, cash: 1, startDate: '2026-06-01' })!;
    expect(st.list[0].changes).toEqual({ retireAge: 62 });
  });

  it('deleting the active scenario makes the baseline active and drops it from the comparison', () => {
    let st = addScenario(emptyScenarios(), 'a', 'A')!;
    st = addScenario(st, 'b', 'B')!;
    st = toggleCompare(st, 'a')!;
    expect(shownPlans(st)).toEqual(['b', 'a']);
    st = deleteScenario(st, 'b');
    expect(st.active).toBe(BASE);
    st = deleteScenario(st, 'a');
    expect(st).toEqual(emptyScenarios());
  });
});

describe('comparing', () => {
  const four = (): ScenarioState => {
    let st = emptyScenarios();
    for (const id of ['a', 'b', 'c', 'd']) st = addScenario(st, id, id.toUpperCase())!;
    return st; // d active
  };

  it(`shows the active plan and up to ${MAX_COMPARE - 1} others`, () => {
    let st = four();
    st = toggleCompare(st, BASE)!; st = toggleCompare(st, 'a')!; st = toggleCompare(st, 'b')!;
    expect(shownPlans(st)).toEqual(['d', BASE, 'a', 'b']);
    expect(toggleCompare(st, 'c')).toBeNull();
    expect(toggleCompare(st, 'd')).toBe(st); // the active plan is always shown
    expect(shownPlans(toggleCompare(st, 'a')!)).toEqual(['d', BASE, 'b']);
  });

  it('making a compared plan active swaps it with the active one', () => {
    let st = toggleCompare(four(), BASE)!;
    st = setActive(st, BASE);
    expect(st.active).toBe(BASE);
    expect(st.compare).toEqual(['d']);
    expect(setActive(st, 'nope')).toBe(st);
  });
});

describe('saved scenarios are checked on load', () => {
  it('drops malformed entries, unknown inputs and inputs of today, and bounds values', () => {
    const B = base();
    const st = sanitizeScenarios({
      list: [
        { id: 'a', name: 'A', changes: { retireAge: 60, cash: 5, nonsense: 1, living: -5 } },
        { id: 'a', name: 'dup id', changes: {} },
        { id: BASE, name: 'bad id', changes: {} },
        { name: 'no id' }, null, 7,
        { id: 'b', name: 'A', changes: [1, 2] },
      ],
      active: 'gone', compare: ['b', 'b', 'gone', BASE, 'a'],
    }, B);
    expect(st.list.map(s => [s.id, s.name])).toEqual([['a', 'A'], ['b', 'A (2)']]);
    // living −5 is out of bounds: it falls back to the baseline's, so it is no change
    expect(st.list[0].changes).toEqual({ retireAge: 60, living: B.living });
    expect(changedKeys(B, st.list[0])).toEqual(['retireAge']);
    expect(st.list[1].changes).toEqual({});
    expect(st.active).toBe(BASE);
    expect(st.compare).toEqual(['b', 'a']);
    expect(sanitizeScenarios(undefined, B)).toEqual(emptyScenarios());
  });

  it('a state saved before scenarios existed loads with none', () => {
    const s = sanitizeSaved({ cur: 'EUR', real: true, inp: { ...DEFAULTS, salary: 500_000 } });
    expect(s.scen).toEqual(emptyScenarios());
    const t = sanitizeSaved({ inp: { ...DEFAULTS }, scen: { list: [{ id: 'a', name: 'A', changes: { retireAge: 60 } }], active: 'a', compare: [BASE] } });
    expect(t.scen.active).toBe('a');
    expect(t.scen.list[0].changes).toEqual({ retireAge: 60 });
  });
});
