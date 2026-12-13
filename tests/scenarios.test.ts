import { describe, expect, it } from 'vitest';
import { DEFAULTS, HOME_DEFAULTS, run, type Home, type Inputs } from '../src/engine';
import { sanitizeSaved } from '../src/ui/state';
import {
  BASE, MAX_COMPARE, MAX_SCENARIOS, NAME_MAX, activeInputs, addScenario, applyScenario, changedKeys, commitEdit, copyName,
  changeCount, childChanges, deleteScenario, diffInputs, emptyScenarios, itemChanges, marketChanges, removedItems, renameScenario,
  promoteScenario, revertChild, revertInput, revertItem, sanitizeScenarios, scenarioFromPlan, setActive, shortName, shownPlans, starters, outlookStarter, OUTLOOK_OFFSETS, toggleCompare, uniqueName, withBaseline,
  type Changes, type ScenarioState,
} from '../src/ui/scenarios';

const owned = (id: string, name: string, price: number, debt: number): Home => ({ ...HOME_DEFAULTS, id, name, ownedNow: true, price, mortgageDebt: debt, bankDebt: 0 });
const later = (id: string, name: string, price: number): Home => ({ ...HOME_DEFAULTS, id, name, ownedNow: false, price, buyDate: '2030-06-01' });
const base = (): Inputs => ({
  ...DEFAULTS, startDate: '2026-12-06', cash: 100_000, ask: 50_000, retireAge: 65, living: 20_000,
  homes: [owned('h1', 'Flat', 3_000_000, 2_000_000), later('h2', 'House', 6_000_000)], children: ['2020-04-01', '2028-01-01'], career: [],
});
const st1 = (changes: Changes): ScenarioState => ({ list: [{ id: 's1', name: 'Retire at 60', changes }], active: 's1', compare: [] });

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

  it('a home is changed field by field: the baseline still reaches the fields the scenario left alone', () => {
    const st = st1({ homes: { edit: { h2: { price: 8_000_000 } } } });
    // the baseline moves the purchase to 2032: the scenario follows, with its own price
    const B = { ...base(), homes: base().homes.map(h => (h.id === 'h2' ? { ...h, buyDate: '2032-01-01', price: 6_500_000 } : h)) };
    const house = activeInputs(B, st).homes[1];
    expect([house.buyDate, house.price]).toEqual(['2032-01-01', 8_000_000]);
    expect(itemChanges(B, st.list[0], 'homes', 'h2')).toEqual({ added: false, fields: ['price'] });
    expect(itemChanges(B, st.list[0], 'homes', 'h1')).toEqual({ added: false, fields: [] });
  });

  it("homes owned today keep the baseline's value and loans; their future (selling, costs) the scenario may change", () => {
    const B = base();
    const I = applyScenario(B, { id: 'x', name: 'x', changes: { homes: { edit: { h1: { price: 1, mortgageDebt: 1, ownedNow: false, sell: true, sellDate: '2035-01-01' } } } } });
    expect([I.homes[0].price, I.homes[0].mortgageDebt, I.homes[0].ownedNow]).toEqual([3_000_000, 2_000_000, true]);
    expect([I.homes[0].sell, I.homes[0].sellDate]).toEqual([true, '2035-01-01']);
  });

  it('a scenario adds homes and leaves out planned ones, but not one owned today', () => {
    const B = base();
    const I = applyScenario(B, { id: 'x', name: 'x', changes: { homes: { remove: ['h1', 'h2'], add: [later('h3', 'Cabin', 2_000_000), owned('h4', 'Invented', 1, 0)] } } });
    expect(I.homes.map(h => h.name)).toEqual(['Flat', 'Cabin']);
    const s = { id: 'x', name: 'x', changes: { homes: { remove: ['h2'], add: [later('h3', 'Cabin', 2_000_000)] } } };
    expect(removedItems(B, s, 'homes').map(h => h.name)).toEqual(['House']);
    expect(itemChanges(B, s, 'homes', 'h3')).toEqual({ added: true, fields: [] });
  });

  it('children already born stay; planned ones can be added or left out', () => {
    const B = base(); // born 2020-04-01, planned 2028-01-01; today 2026-12-06
    const I = applyScenario(B, { id: 'x', name: 'x', changes: { children: { remove: ['2028-01-01', '2020-04-01'], add: ['2030-05-01', '2019-01-01'] } } });
    expect(I.children).toEqual(['2020-04-01', '2030-05-01']);
    // a baseline change to another planned child still reaches the scenario
    const B2 = { ...B, children: [...B.children, '2033-03-03'] };
    expect(applyScenario(B2, { id: 'x', name: 'x', changes: { children: { remove: ['2028-01-01'] } } }).children).toEqual(['2020-04-01', '2033-03-03']);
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

  it('records per field which homes change, which are added and which left out', () => {
    const B = base();
    const edited = { ...B, homes: [{ ...B.homes[0], price: 1, sell: true }, later('', 'Cabin', 2_000_000)] };
    expect(diffInputs(B, edited)).toEqual({ homes: { edit: { h1: { sell: true } }, add: [{ ...later('', 'Cabin', 2_000_000), id: 'h3' }], remove: ['h2'] } });
    expect(diffInputs(B, { ...B, homes: [{ ...B.homes[0], price: 1 }, B.homes[1]] })).toEqual({});
  });

  it('records planned children added and left out', () => {
    const B = base();
    expect(diffInputs(B, { ...B, children: ['2020-04-01', '2031-01-01'] })).toEqual({ children: { add: ['2031-01-01'], remove: ['2028-01-01'] } });
    expect(diffInputs(B, { ...B, children: ['2028-01-01'] })).toEqual({}); // a child already born cannot be left out
  });

  it('counts each changed field, item and child', () => {
    const B = base();
    const s = { id: 'x', name: 'x', changes: { retireAge: 60, homes: { edit: { h2: { price: 1, buyDate: '2031-01-01' } }, add: [later('h3', 'Cabin', 1)] }, children: { remove: ['2028-01-01'] } } };
    expect(changeCount(B, s)).toBe(5);
    expect(childChanges(B, s)).toEqual({ add: [], remove: ['2028-01-01'] });
  });

  it('reverts one field of an item, a whole item, or a child', () => {
    let st = st1({ homes: { edit: { h2: { price: 1, buyDate: '2031-01-01' } }, add: [later('h3', 'Cabin', 1)], remove: [] }, children: { remove: ['2028-01-01'], add: ['2031-01-01'] } });
    st = revertItem(st, 's1', 'homes', 'h2', 'price');
    expect(st.list[0].changes.homes!.edit).toEqual({ h2: { buyDate: '2031-01-01' } });
    st = revertItem(st, 's1', 'homes', 'h2', 'buyDate');
    expect(st.list[0].changes.homes!.edit).toEqual({});
    st = revertItem(st, 's1', 'homes', 'h3');
    expect(st.list[0].changes.homes!.add).toEqual([]);
    st = revertChild(revertChild(st, 's1', '2028-01-01'), 's1', '2031-01-01');
    expect(st.list[0].changes.children).toEqual({ remove: [], add: [] });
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

  it('in a scenario, the baseline is drawn next to it unless taken out or the comparison is full', () => {
    const st = four();
    expect(shownPlans(withBaseline(st))).toEqual(['d', BASE]);
    expect(withBaseline(st, true)).toBe(st);
    // already there: unchanged, keeping its place
    const a = toggleCompare(toggleCompare(st, 'a')!, BASE)!;
    expect(withBaseline(a)).toBe(a);
    // full: nothing pushed out
    const full = toggleCompare(toggleCompare(toggleCompare(st, 'a')!, 'b')!, 'c')!;
    expect(withBaseline(full)).toBe(full);
    // on the baseline itself: nothing to add
    const onBase = setActive(st, BASE);
    expect(withBaseline(onBase)).toBe(onBase);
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

  it('a what-if saved with the old investment account choice keeps it as a share taxed yearly', () => {
    const st = sanitizeScenarios({ list: [{ id: 'a', name: 'Shares', changes: { depotMode: 'realisation' } }] }, base());
    expect(st.list[0].changes).toEqual({ depotLager: 0 });
  });

  it('checks list changes: unknown items, locked fields, bad values and the old whole-list form are dropped', () => {
    const B = base();
    const st = sanitizeScenarios({ list: [
      { id: 'a', name: 'A', changes: { homes: { edit: { h1: { price: 1, sell: true }, h2: { downPct: 7, mortgagePct: 0.7, appreciation: 0.03 }, gone: { price: 1 } }, add: [{ name: 'Cabin', id: 'h1' }, { name: 'Mine', ownedNow: true }], remove: ['h1', 'h2', 'nope'] } } },
      { id: 'b', name: 'B', changes: { homes: [later('h9', 'Old form', 1)], children: { add: ['2031-01-01', 'bad'], remove: ['2020-04-01'] } } },
    ] }, B);
    const a = st.list[0].changes.homes!;
    // downPct 7 is out of bounds: it falls back to the baseline home's
    expect(a.edit).toEqual({ h1: { sell: true }, h2: { downPct: B.homes[1].downPct, mortgagePct: 0.7, appreciation: 0.03 } });
    expect(a.add!.map(h => [h.id, h.name])).toEqual([['h3', 'Cabin']]);
    expect(a.remove).toEqual(['h2']);
    expect(st.list[1].changes).toEqual({ children: { add: ['2031-01-01'] } });
  });

  it('a saved plan from before ids matches homes by name', () => {
    const B = base();
    const old = { ...B, homes: [{ ...B.homes[1], id: undefined, price: 7_000_000 }] };
    const st = scenarioFromPlan(emptyScenarios(), B, 'p', 'Old plan', old)!;
    expect(st.list[0].changes.homes).toEqual({ edit: { h2: { price: 7_000_000 } } });
  });

  it('a state saved before scenarios existed loads with none', () => {
    const s = sanitizeSaved({ cur: 'EUR', real: true, inp: { ...DEFAULTS, salary: 500_000 } });
    expect(s.scen).toEqual(emptyScenarios());
    const t = sanitizeSaved({ inp: { ...DEFAULTS }, scen: { list: [{ id: 'a', name: 'A', changes: { retireAge: 60 } }], active: 'a', compare: [BASE] } });
    expect(t.scen.active).toBe('a');
    expect(t.scen.list[0].changes).toEqual({ retireAge: 60 });
  });
});

describe('making a scenario the baseline', () => {
  it('its inputs become the baseline; the old baseline is kept as a scenario; the others run the same plans', () => {
    const B = base();
    const extra = { ...later('x', 'Cabin', 1_000_000) };
    const st: ScenarioState = {
      list: [
        { id: 's1', name: 'Retire at 60', changes: { retireAge: 60, homes: { edit: { h2: { price: 7_000_000 } } } } },
        { id: 's2', name: 'Spend more', changes: { living: 30_000, homes: { add: [extra] } } },
      ],
      active: 's1', compare: [BASE, 's2'],
    };
    const before = st.list.map(s => applyScenario(B, s));
    const r = promoteScenario(B, st, 's1')!;
    expect(r.base.retireAge).toBe(60);
    expect(r.base.homes.find(h => h.id === 'h2')!.price).toBe(7_000_000);
    expect(r.st.active).toBe(BASE);
    // the old baseline sits where the scenario was, and is compared where the baseline was
    expect(r.st.list.map(s => [s.id, s.name])).toEqual([['s1', 'Previous baseline'], ['s2', 'Spend more']]);
    expect(r.st.compare).toEqual(['s1', 's2']);
    expect(applyScenario(r.base, r.st.list[0])).toEqual(B);
    expect(applyScenario(r.base, r.st.list[1])).toEqual(before[1]);
    // only what differs from the new baseline is kept
    expect(r.st.list[0].changes).toEqual({ retireAge: 65, homes: { edit: { h2: { price: 6_000_000 } } } });
    expect(promoteScenario(B, st, BASE)).toBeNull();
  });
});

describe('starter scenarios', () => {
  it('retire earlier, spend less, without the planned home, lower returns', () => {
    const B = { ...base(), birthDate: '1990-03-01', yearly: 40_000, eqReturn: 0.07, penReturn: 0.055 };
    const S = starters(B);
    expect(S.map(x => x.name)).toEqual(['Retire at 62', 'Spend 10% less', 'Without House', 'Returns 6% and 4,5%', 'Pessimistic outlook', 'Optimistic outlook']);
    expect(S.map(x => x.market)).toEqual([false, false, false, true, true, true]);
    expect(S[0].changes).toEqual({ retireAge: 62 });
    // 20.000 × 0,9 = 18.000; 40.000 × 0,9 = 36.000
    expect(S[1].changes).toEqual({ living: 18_000, yearly: 36_000 });
    // the flat is owned today: only the house bought later is offered
    expect(S[2].changes).toEqual({ homes: { remove: ['h2'] } });
    expect(applyScenario(B, { id: 'x', name: 'x', changes: S[2].changes }).homes.map(h => h.id)).toEqual(['h1']);
    expect(S[3].changes).toEqual({ eqReturn: 0.06, penReturn: 0.045 });
  });
  it('rounds to 100 kr, and leaves out what does not apply', () => {
    // aged 36 on 06.12.2026: retiring at 38 − 3 = 35 is already past
    const B = { ...base(), birthDate: '1990-03-01', retireAge: 38, living: 7_777, yearly: 0, homes: [owned('h1', 'Flat', 3_000_000, 2_000_000)] };
    const S = starters(B);
    expect(S.map(x => x.name)).toEqual(['Spend 10% less', 'Returns 6% and 4,5%', 'Pessimistic outlook', 'Optimistic outlook']);
    // 7.777 × 0,9 = 6.999,3 → 7.000
    expect(S[0].changes).toEqual({ living: 7_000, yearly: 0 });
  });
  it('no lower returns below the inputs\' minimum (−10%); long home names cut at a word', () => {
    const B = { ...base(), eqReturn: -0.095, homes: [later('h2', 'Apartment on Nørrebrogade 12, Copenhagen N', 1)] };
    const S = starters(B);
    expect(S.filter(x => x.market).map(x => x.name)).toEqual(['Pessimistic outlook', 'Optimistic outlook']);
    // the pessimistic outlook stops at the inputs' minimum
    expect(S.find(x => x.name === 'Pessimistic outlook')!.changes.eqReturn).toBe(-0.1);
    expect(S.find(x => x.name.startsWith('Without'))!.name).toBe('Without Apartment on Nørrebrogade 12…');
    expect(shortName('Short')).toBe('Short');
  });
});

describe('pessimistic and optimistic outlooks', () => {
  it('move every guess about the years ahead, homes included', () => {
    const v = { ...later('h2', 'Flat', 3_000_000), rateType: 'variable' as const, rateLater: 0.03, appreciation: 0.03 };
    const B = { ...base(), eqReturn: 0.07, penReturn: 0.055, cashRate: 0.02, inflation: 0.025, salaryGrowth: 0.03, partner: false, homes: [owned('h1', 'Flat', 3_000_000, 2_000_000), v] };
    const P = outlookStarter(B, 'pessimistic'), O = outlookStarter(B, 'optimistic');
    expect(P.changes).toEqual({
      eqReturn: 0.05, penReturn: 0.04, cashRate: 0.01, inflation: 0.035, salaryGrowth: 0.02,
      homes: { edit: { h1: { appreciation: +(B.homes[0].appreciation - 0.02).toFixed(4) }, h2: { appreciation: 0.01, rateLater: 0.04 } } },
    });
    expect(O.changes.eqReturn).toBe(0.08);
    expect(O.changes.homes!.edit!.h2).toEqual({ appreciation: 0.04, rateLater: 0.02 });
    // no partner: their raises left alone, and not named
    expect('partnerGrowth' in P.changes).toBe(false);
    expect(P.what).not.toMatch(/partner/);
    expect(P.what).toMatch(/stocks −2 pp/);
    expect(P.market && O.market).toBe(true);
  });
  it('pessimistic ends lower and optimistic higher than the baseline', () => {
    const B = { ...base(), partner: false };
    const end = (I: Inputs) => run(I).years.at(-1)!.netWorth;
    const p = end(applyScenario(B, { id: 'p', name: 'p', changes: outlookStarter(B, 'pessimistic').changes }));
    const o = end(applyScenario(B, { id: 'o', name: 'o', changes: outlookStarter(B, 'optimistic').changes }));
    expect(p).toBeLessThan(end(B));
    expect(o).toBeGreaterThan(end(B));
    expect(OUTLOOK_OFFSETS.pessimistic.eqReturn).toBeLessThan(0);
  });
});
