// Scenarios: the baseline plan and any number of what-ifs. A scenario keeps only what it changes;
// everything else follows the baseline, so a change to the baseline reaches every scenario that did
// not change that same thing itself. Homes and work changes are matched by id, field by field: a
// scenario that changes the price of the house still follows the baseline's buying date for it. It may
// also add items or leave out baseline items. Children are dates: a scenario adds or leaves out planned
// children. What is true today (the start date, dates of birth, balances, the things you own, the value and loans
// of homes owned today, children already born) always comes from the baseline: one today, many futures.
// Pure: no DOM, unit-tested.
import { DEFAULTS, ageOn, dayOf, migrateInputs, type CareerStep, type Home, type Inputs } from '../engine';
import { FIELD_BY_KEY, HOME_FIELD_BY_KEY, freeId, sanitizeCareerStep, sanitizeHome, sanitizeInputs } from './schema';

/** The id that names the baseline in `active` and `compare`. */
export const BASE = 'base';
export const BASE_NAME = 'Baseline';

/** At most this many scenarios besides the baseline. */
export const MAX_SCENARIOS = 8;
/** At most this many plans on one chart and in one table: the active one and up to three others. */
export const MAX_COMPARE = 4;
export const NAME_MAX = 40;

/** Changes to a list matched by id: fields changed per item, items added, baseline items left out. */
export interface ListChanges<T> { edit?: Record<string, Partial<T>>; add?: T[]; remove?: string[] }
/** Planned children (dates) added or left out. */
export interface DateChanges { add?: string[]; remove?: string[] }

export type ListKey = 'homes' | 'career' | 'partnerCareer';
export type ScalarKey = Exclude<keyof Inputs, ListKey | 'children'>;
export type Changes = Partial<Pick<Inputs, ScalarKey>> & { homes?: ListChanges<Home>; career?: ListChanges<CareerStep>; partnerCareer?: ListChanges<CareerStep>; children?: DateChanges };

/** One what-if: its name and what it changes from the baseline. */
export interface Scenario { id: string; name: string; changes: Changes }

export interface ScenarioState {
  list: Scenario[];
  /** The plan being edited and shown: BASE or a scenario's id. */
  active: string;
  /** Other plans drawn and tabulated next to the active one (BASE or ids), at most MAX_COMPARE − 1. */
  compare: string[];
}

export const emptyScenarios = (): ScenarioState => ({ list: [], active: BASE, compare: [] });

type Key = keyof Inputs;
const SCALAR_KEYS = (Object.keys(DEFAULTS) as Key[]).filter((k): k is ScalarKey => k !== 'homes' && k !== 'career' && k !== 'partnerCareer' && k !== 'children');

/** Inputs that describe today, always the baseline's. The partner's only when the baseline has one (a scenario may add a partner). */
/** Where you live today too: a scenario moves abroad with a move on a date. */
const TODAY_KEYS: ScalarKey[] = ['startDate', 'birthDate', 'taxSystem', 'cash', 'ask', 'depot', 'pension', 'alderNow', 'ordinaryNow', 'eurDkk', 'things'];
const PARTNER_TODAY_KEYS: ScalarKey[] = ['partnerBirth', 'partnerPension'];
export const sharedKeys = (base: Inputs): ScalarKey[] => (base.partner ? [...TODAY_KEYS, ...PARTNER_TODAY_KEYS] : TODAY_KEYS);

/** Of a home owned today: its value, what it cost and the loans as they stand. Its use, costs, refinancing and sale a scenario may change. */
export const TODAY_HOME_KEYS = [
  'country', 'price', 'basis', 'mortgageDebt', 'bankDebt', 'mortgageRate', 'bidrag', 'mortgageTerm', 'ioYears',
  'rateType', 'resetYears', 'bankRate', 'bankTerm',
] as const satisfies readonly (keyof Home)[];

/** Market assumptions: a scenario may change them, but then the plans no longer face the same markets. */
export const MARKET_KEYS: ScalarKey[] = ['inflation', 'eqReturn', 'eqVol', 'penReturn', 'penVol', 'cashRate', 'swr', 'retCorr', 'homeVol', 'homeCorr', 'rateVol'];

const clone = <T>(x: T): T => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return Number.isNaN(a) && Number.isNaN(b);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every(k => k in b && deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

type Item = { id?: string };
const field = (x: unknown, k: string) => (x as Record<string, unknown>)[k];

// ---- lists matched by id ----

/** A list's rules: fields of a baseline item a scenario cannot change, items it cannot leave out or add. */
interface ListRule<T> { prefix: string; locked(item: T): readonly string[]; keep(item: T): boolean; addable(item: T): boolean; sanitize(raw: unknown, defaults?: T): T }
const RULES: { homes: ListRule<Home>; career: ListRule<CareerStep>; partnerCareer: ListRule<CareerStep> } = {
  homes: {
    // you own what you own: a home owned today keeps its value and loans, and cannot be left out or added
    prefix: 'h',
    locked: h => (h.ownedNow ? ['id', 'ownedNow', ...TODAY_HOME_KEYS] : ['id', 'ownedNow']),
    keep: h => h.ownedNow,
    addable: h => !h.ownedNow,
    sanitize: (raw, d) => sanitizeHome(raw, undefined, d),
  },
  career: { prefix: 'c', locked: () => ['id'], keep: () => false, addable: () => true, sanitize: (raw, d) => sanitizeCareerStep(raw, d) },
  partnerCareer: { prefix: 'p', locked: () => ['id'], keep: () => false, addable: () => true, sanitize: (raw, d) => sanitizeCareerStep(raw, d) },
};

function applyList<T extends Item>(base: T[], ch: ListChanges<T> | undefined, rule: ListRule<T>): T[] {
  if (!ch) return clone(base);
  const removed = new Set(ch.remove ?? []), ids = new Set(base.map(x => x.id));
  const kept = base.filter(x => !(x.id && removed.has(x.id) && !rule.keep(x))).map(x => {
    const e = x.id ? ch.edit?.[x.id] : undefined;
    if (!e) return clone(x);
    const locked = new Set(rule.locked(x));
    return { ...clone(x), ...clone(Object.fromEntries(Object.entries(e).filter(([k]) => !locked.has(k)))) } as T;
  });
  return [...kept, ...(ch.add ?? []).filter(x => !ids.has(x.id) && rule.addable(x)).map(clone)];
}

/** What a list changes from the baseline's. Added items get ids the baseline does not use. */
function diffList<T extends Item>(base: T[], edited: T[], rule: ListRule<T>): ListChanges<T> | undefined {
  const byId = new Map(base.map(x => [x.id, x])), have = new Set(edited.map(x => x.id)), used = new Set(base.map(x => x.id));
  const edit: Record<string, Partial<T>> = {}, add: T[] = [];
  for (const x of edited) {
    const b = x.id ? byId.get(x.id) : undefined;
    if (!b) {
      if (!rule.addable(x)) continue;
      const id = x.id && !used.has(x.id) ? x.id : freeId(rule.prefix, used);
      used.add(id);
      add.push({ ...clone(x), id });
      continue;
    }
    const locked = new Set(rule.locked(b));
    const d = Object.fromEntries(Object.entries(x).filter(([k, v]) => !locked.has(k) && !deepEqual(field(b, k), v)));
    if (Object.keys(d).length) edit[b.id!] = clone(d) as Partial<T>;
  }
  const remove = base.filter(b => b.id && !have.has(b.id) && !rule.keep(b)).map(b => b.id!);
  const out: ListChanges<T> = {};
  if (Object.keys(edit).length) out.edit = edit;
  if (add.length) out.add = add;
  if (remove.length) out.remove = remove;
  return Object.keys(out).length ? out : undefined;
}

// ---- children: dates; those already born are fixed ----

const planned = (base: Inputs, d: string) => d > base.startDate;
/** `a` without the dates in `b`, each taken away once. */
const minus = (a: string[], b: string[]) => { const left = [...b]; return a.filter(d => { const i = left.indexOf(d); if (i >= 0) left.splice(i, 1); return i < 0; }); };

function applyChildren(base: Inputs, ch: DateChanges | undefined): string[] {
  if (!ch) return [...base.children];
  const left = [...(ch.remove ?? [])];
  const kept = base.children.filter(d => {
    const i = planned(base, d) ? left.indexOf(d) : -1;
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
  return [...kept, ...(ch.add ?? []).filter(d => planned(base, d))];
}

function diffChildren(base: Inputs, edited: string[]): DateChanges | undefined {
  const b = base.children.filter(d => planned(base, d)), e = edited.filter(d => planned(base, d));
  const add = minus(e, b), remove = minus(b, e), out: DateChanges = {};
  if (add.length) out.add = add;
  if (remove.length) out.remove = remove;
  return Object.keys(out).length ? out : undefined;
}

// ---- applying and diffing whole plans ----

/** The inputs a scenario runs with: the baseline, its changes, and today from the baseline. */
export function applyScenario(base: Inputs, s: Scenario | undefined): Inputs {
  const out = clone(base);
  if (!s) return out;
  const shared = new Set<Key>(sharedKeys(base)), c = s.changes;
  for (const k of SCALAR_KEYS) if (k in c && !shared.has(k)) (out as unknown as Record<Key, unknown>)[k] = clone(c[k]);
  out.homes = applyList(base.homes, c.homes, RULES.homes);
  out.career = applyList(base.career, c.career, RULES.career);
  out.partnerCareer = applyList(base.partnerCareer ?? [], c.partnerCareer, RULES.partnerCareer);
  out.children = applyChildren(base, c.children);
  return out;
}

/** What a scenario's full inputs change from the baseline. */
export function diffInputs(base: Inputs, edited: Inputs): Changes {
  const shared = new Set<Key>(sharedKeys(base)), out: Changes = {};
  for (const k of SCALAR_KEYS) if (k in edited && !shared.has(k) && !deepEqual(base[k], edited[k])) (out as Record<string, unknown>)[k] = clone(edited[k]);
  const homes = diffList(base.homes, edited.homes ?? base.homes, RULES.homes);
  const career = diffList(base.career, edited.career ?? base.career, RULES.career);
  const pCareer = diffList(base.partnerCareer ?? [], edited.partnerCareer ?? base.partnerCareer ?? [], RULES.partnerCareer);
  const children = diffChildren(base, edited.children ?? base.children);
  if (homes) out.homes = homes;
  if (career) out.career = career;
  if (pCareer) out.partnerCareer = pCareer;
  if (children) out.children = children;
  return out;
}

/** Plain inputs a scenario really changes (a stored value equal to the baseline's is no change), in form order. */
export function changedKeys(base: Inputs, s: Scenario): ScalarKey[] {
  const I = applyScenario(base, s);
  return SCALAR_KEYS.filter(k => k in s.changes && !deepEqual(base[k], I[k]));
}

/** What a scenario does to one item of a list: added by it, or the fields it changes. Items it leaves out: `removedItems`. */
export function itemChanges(base: Inputs, s: Scenario | undefined, list: ListKey, id: string | undefined): { added: boolean; fields: string[] } {
  if (!s || !id) return { added: false, fields: [] };
  const b = (base[list] as Item[]).find(x => x.id === id);
  const now = (applyScenario(base, s)[list] as Item[]).find(x => x.id === id);
  if (!now) return { added: false, fields: [] };
  if (!b) return { added: true, fields: [] };
  return { added: false, fields: Object.keys(now).filter(k => k !== 'id' && !deepEqual(field(b, k), field(now, k))) };
}

/** Baseline items a scenario leaves out (shown with a way to bring them back). */
export function removedItems<L extends ListKey>(base: Inputs, s: Scenario | undefined, list: L): Inputs[L] {
  if (!s) return [] as unknown as Inputs[L];
  const ids = new Set((applyScenario(base, s)[list] as Item[]).map(x => x.id));
  return (base[list] as Item[]).filter(x => !ids.has(x.id)) as Inputs[L];
}

/** Planned children a scenario adds and leaves out. */
export const childChanges = (base: Inputs, s: Scenario | undefined): { add: string[]; remove: string[] } => {
  const k = s ? diffChildren(base, applyScenario(base, s).children) : undefined;
  return { add: k?.add ?? [], remove: k?.remove ?? [] };
};

/** How many changes a scenario makes: each plain input, each changed field of an item, each item or child added or left out. */
export function changeCount(base: Inputs, s: Scenario): number {
  const I = applyScenario(base, s);
  const items = (list: ListKey) => (I[list] as Item[]).reduce((n, x) => { const c = itemChanges(base, s, list, x.id); return n + (c.added ? 1 : c.fields.length); }, 0)
    + (removedItems(base, s, list) as Item[]).length;
  const kids = childChanges(base, s);
  return changedKeys(base, s).length + items('homes') + items('career') + items('partnerCareer') + kids.add.length + kids.remove.length;
}

/** Market assumptions a scenario changes: shown as a warning, since the plans no longer face the same markets. */
export const marketChanges = (base: Inputs, s: Scenario): ScalarKey[] => changedKeys(base, s).filter(k => MARKET_KEYS.includes(k));

export const findScenario = (st: ScenarioState, id: string): Scenario | undefined => st.list.find(s => s.id === id);

/** The inputs of the active plan. */
export const activeInputs = (base: Inputs, st: ScenarioState): Inputs => applyScenario(base, findScenario(st, st.active));

/** The name of a plan by id: the baseline's or a scenario's. */
export const planName = (st: ScenarioState, id: string): string => (id === BASE ? BASE_NAME : findScenario(st, id)?.name ?? '');

/** A name no other plan uses (case ignored): "Retire at 60", then "Retire at 60 (2)". Empty names become "Scenario N". */
export function uniqueName(st: ScenarioState, name: string, except?: string): string {
  const used = new Set([BASE_NAME, ...st.list.filter(s => s.id !== except).map(s => s.name)].map(n => n.toLowerCase()));
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) || `Scenario ${st.list.length + 1}`;
  if (!used.has(clean.toLowerCase())) return clean;
  for (let k = 2; ; k++) {
    const suffix = ` (${k})`, n = clean.slice(0, NAME_MAX - suffix.length) + suffix;
    if (!used.has(n.toLowerCase())) return n;
  }
}

/**
 * Applies an edit of the active plan, given its full inputs after the edit. On the baseline the
 * inputs are replaced; on a scenario only what differs from the baseline is kept, so setting an input
 * back to the baseline's value removes that change. Inputs that describe today stay the baseline's.
 */
export function commitEdit(base: Inputs, st: ScenarioState, edited: Inputs): { base: Inputs; st: ScenarioState } {
  if (st.active === BASE || !findScenario(st, st.active)) return { base: edited, st };
  return { base, st: { ...st, list: st.list.map(s => (s.id === st.active ? { ...s, changes: diffInputs(base, edited) } : s)) } };
}

const withChanges = (st: ScenarioState, id: string, f: (c: Changes) => Changes): ScenarioState =>
  ({ ...st, list: st.list.map(s => (s.id === id ? { ...s, changes: f(clone(s.changes)) } : s)) });

/** One change of a scenario: a plain input, an item (or one of its fields), or a planned child. */
export type ChangeRef = { kind: 'input'; key: ScalarKey } | { kind: 'item'; list: ListKey; id: string; field?: string } | { kind: 'child'; date: string };

/**
 * Makes one change of a scenario the baseline's too ("Use in baseline"): the baseline takes the scenario's value
 * (a field, an item it adds or leaves out, a child it adds or leaves out), so the scenario no longer changes it.
 * Other scenarios keep their own changes and otherwise follow the new baseline, as with any edit of the baseline.
 */
export function adoptChange(base: Inputs, st: ScenarioState, id: string, r: ChangeRef): { base: Inputs; st: ScenarioState } | null {
  const s = findScenario(st, id);
  if (!s) return null;
  const I = applyScenario(base, s), next = clone(base) as Inputs;
  if (r.kind === 'input') {
    if (sharedKeys(base).includes(r.key)) return null;
    (next as unknown as Record<string, unknown>)[r.key] = clone(I[r.key]);
  } else if (r.kind === 'item') {
    const b = (base[r.list] ?? []) as Item[], now = ((I[r.list] ?? []) as Item[]).find(x => x.id === r.id);
    const inBase = b.some(x => x.id === r.id);
    let list: Item[];
    if (r.field) {
      if (!now || !inBase) return null;
      list = b.map(x => (x.id === r.id ? { ...clone(x), [r.field!]: clone(field(now, r.field!)) } : clone(x)));
    } else if (now && !inBase) list = [...clone(b), clone(now)]; // added by the scenario
    else if (!now && inBase) list = b.filter(x => x.id !== r.id).map(clone); // left out by it
    else return null;
    (next as unknown as Record<string, unknown>)[r.list] = list;
  } else {
    const has = I.children.includes(r.date), had = base.children.includes(r.date);
    if (has === had) return null;
    next.children = has ? [...base.children, r.date].sort() : base.children.filter(d => d !== r.date);
  }
  // the scenario keeps its other changes: what it is, measured against the new baseline
  const changes = diffInputs(next, I);
  return { base: next, st: { ...st, list: st.list.map(x => (x.id === id ? { ...x, changes } : x)) } };
}

/** Puts one plain input of a scenario back to the baseline's. */
export const revertInput = (st: ScenarioState, id: string, k: ScalarKey): ScenarioState =>
  withChanges(st, id, c => { delete c[k]; return c; });

/**
 * Puts one field of an item back to the baseline's. Without a field, the whole item: its changes are
 * dropped, a baseline item left out comes back, an item the scenario added goes.
 */
export const revertItem = (st: ScenarioState, id: string, list: ListKey, itemId: string, fieldKey?: string): ScenarioState =>
  withChanges(st, id, c => {
    const l = c[list] as ListChanges<Item> | undefined;
    if (!l) return c;
    if (fieldKey) {
      const e = l.edit?.[itemId] as Record<string, unknown> | undefined;
      if (e) { delete e[fieldKey]; if (!Object.keys(e).length) delete l.edit![itemId]; }
    } else {
      if (l.edit) delete l.edit[itemId];
      l.remove = l.remove?.filter(x => x !== itemId);
      l.add = l.add?.filter(x => x.id !== itemId);
    }
    return c;
  });

/** Brings back a planned child the scenario leaves out, or drops one it adds. */
export const revertChild = (st: ScenarioState, id: string, date: string): ScenarioState =>
  withChanges(st, id, c => {
    const k = c.children;
    if (!k) return c;
    const once = (a: string[] | undefined) => { const i = a?.indexOf(date) ?? -1; return i < 0 ? a : [...a!.slice(0, i), ...a!.slice(i + 1)]; };
    const r = once(k.remove);
    if (r !== k.remove) k.remove = r; else k.add = once(k.add);
    return c;
  });

/**
 * A new scenario, made active: a copy of `from` (BASE: no changes yet, or a scenario's changes) named
 * `name`, or from `changes` when given (a saved plan tried as a scenario). null when MAX_SCENARIOS are kept.
 */
export function addScenario(st: ScenarioState, id: string, name: string, from: string = BASE, changes?: Changes): ScenarioState | null {
  if (st.list.length >= MAX_SCENARIOS || id === BASE || findScenario(st, id)) return null;
  const s: Scenario = { id, name: uniqueName(st, name), changes: clone(changes ?? findScenario(st, from)?.changes ?? {}) };
  return { ...st, list: [...st.list, s], active: id };
}

/** "Copy of Retire at 60" for Duplicate. */
export const copyName = (st: ScenarioState, id: string): string => uniqueName(st, `Copy of ${planName(st, id)}`);

/**
 * A saved plan's inputs as a new scenario: what they change from today's baseline (today's facts stay
 * the baseline's). Its homes and work changes are matched to the baseline's by id and name, else by name.
 */
export function scenarioFromPlan(st: ScenarioState, base: Inputs, id: string, name: string, inputs: Inputs): ScenarioState | null {
  const match = <T extends Item & { name: string }>(items: T[], baseItems: T[]): T[] => items.map(x => {
    if (baseItems.some(b => b.id === x.id && b.name === x.name)) return x;
    const b = baseItems.find(y => y.name === x.name);
    return { ...x, id: b?.id };
  });
  return addScenario(st, id, name, BASE, diffInputs(base, { ...inputs, homes: match(inputs.homes, base.homes), career: match(inputs.career, base.career), partnerCareer: match(inputs.partnerCareer ?? [], base.partnerCareer ?? []) }));
}

/** A name cut to NAME_MAX at a word boundary, with "…" when cut. */
export function shortName(t: string): string {
  const s = t.replace(/\s+/g, ' ').trim();
  if (s.length <= NAME_MAX) return s;
  const cut = s.slice(0, NAME_MAX - 1), sp = cut.lastIndexOf(' ');
  return (sp > NAME_MAX / 2 ? cut.slice(0, sp) : cut).replace(/[\s,.;:]+$/, '') + '…';
}

/**
 * A ready-made what-if offered in the scenario bar: its name, what it changes in words (read out and
 * in the message once made), whether it changes a market assumption, and its changes.
 */
export interface Starter { name: string; what: string; market: boolean; changes: Changes }

const pctText = (x: number) => `${+(x * 100).toFixed(2)}%`.replace('.', ',');

/**
 * Ready-made what-ifs for the baseline: retiring 3 years earlier (when that is still ahead), spending
 * 10% less (living and yearly costs, to the nearest 100 kr), leaving out the first home not bought yet,
 * and stock and pension returns 1 percentage point lower (a market assumption; not offered below the
 * inputs' minimum). Names carry the values the scenario keeps, since they stay when the baseline changes.
 */
export function starters(base: Inputs): Starter[] {
  const out: Starter[] = [];
  const age = ageOn(dayOf(base.birthDate), dayOf(base.startDate)), r = base.retireAge - 3;
  if (r > age) out.push({ name: `Retire at ${r}`, what: `retirement age from ${base.retireAge} to ${r}`, market: false, changes: { retireAge: r } });
  const less = (x: number) => Math.round(x * 0.9 / 100) * 100;
  if (base.living > 0 || base.yearly > 0) out.push({ name: 'Spend 10% less', what: 'living and yearly costs 10% lower', market: false, changes: { living: less(base.living), yearly: less(base.yearly) } });
  const h = base.homes.find(x => !x.ownedNow && x.buyDate > base.startDate);
  if (h?.id) out.push({ name: shortName(`Without ${h.name}`), what: `${h.name} not bought`, market: false, changes: { homes: { remove: [h.id] } } });
  const pt = (x: number) => +(x - 0.01).toFixed(4), eq = pt(base.eqReturn), pen = pt(base.penReturn);
  const min = (k: string) => (FIELD_BY_KEY.get(k) as { min?: number } | undefined)?.min ?? -Infinity;
  if (eq >= min('eqReturn') && pen >= min('penReturn')) {
    out.push({ name: `Returns ${pctText(eq)} and ${pctText(pen)}`, what: `stock and pension returns 1 percentage point lower each year, a market assumption`, market: true, changes: { eqReturn: eq, penReturn: pen } });
  }
  for (const k of ['pessimistic', 'optimistic'] as const) out.push(outlookStarter(base, k));
  return out;
}

/**
 * Pessimistic and optimistic outlooks: every guess about the years ahead moved at once, against you or
 * for you, in percentage points a year from the baseline's. Returns and pay move most (they are the
 * least certain); inflation raises costs while returns stay nominal; homes' price growth and the rate
 * their variable loans reset to. Downside moves are larger than upside ones. See docs/ASSUMPTIONS.md M2.
 */
export const OUTLOOK_OFFSETS = {
  pessimistic: { eqReturn: -0.02, penReturn: -0.015, cashRate: -0.01, inflation: 0.01, salaryGrowth: -0.01, partnerGrowth: -0.01, appreciation: -0.02, rateLater: 0.01 },
  optimistic: { eqReturn: 0.01, penReturn: 0.01, cashRate: 0.005, inflation: -0.005, salaryGrowth: 0.005, partnerGrowth: 0.005, appreciation: 0.01, rateLater: -0.01 },
} as const;
type OutlookKey = keyof typeof OUTLOOK_OFFSETS.pessimistic;
const OUTLOOK_LABELS: Record<OutlookKey, string> = {
  eqReturn: 'stocks', penReturn: 'pensions', cashRate: 'cash interest', inflation: 'inflation', salaryGrowth: 'raises',
  partnerGrowth: "partner's raises", appreciation: 'home prices', rateLater: 'variable mortgage rates at reset',
};
const ptsText = (x: number) => `${x > 0 ? '+' : '−'}${pctText(Math.abs(x)).replace('%', '')} pp`;

/** The baseline under a pessimistic or optimistic outlook, as a ready-made scenario (values kept within each input's bounds). */
export function outlookStarter(base: Inputs, kind: 'pessimistic' | 'optimistic'): Starter {
  const o = OUTLOOK_OFFSETS[kind];
  const bound = (min: number | undefined, max: number | undefined, x: number) => +Math.min(max ?? Infinity, Math.max(min ?? -Infinity, x)).toFixed(4);
  const field = (k: string) => FIELD_BY_KEY.get(k) as { min?: number; max?: number } | undefined;
  const changes: Changes = {};
  const scalars: ('eqReturn' | 'penReturn' | 'cashRate' | 'inflation' | 'salaryGrowth' | 'partnerGrowth')[] = ['eqReturn', 'penReturn', 'cashRate', 'inflation', 'salaryGrowth', ...(base.partner ? ['partnerGrowth' as const] : [])];
  for (const k of scalars) {
    const f = field(k), v = bound(f?.min, f?.max, (base[k] as number) + o[k]);
    if (v !== base[k]) (changes as Record<string, number>)[k] = v;
  }
  const edit: Record<string, Partial<Home>> = {};
  for (const h of base.homes) {
    if (!h.id) continue;
    const e: Partial<Home> = {};
    const af = HOME_FIELD_BY_KEY.get('appreciation') as { min?: number; max?: number } | undefined, a = bound(af?.min, af?.max, h.appreciation + o.appreciation);
    if (a !== h.appreciation) e.appreciation = a;
    if (h.rateType === 'variable') { const r = bound(0, 0.2, h.rateLater + o.rateLater); if (r !== h.rateLater) e.rateLater = r; }
    if (Object.keys(e).length) edit[h.id] = e;
  }
  if (Object.keys(edit).length) changes.homes = { edit };
  const keys = (Object.keys(o) as OutlookKey[]).filter(k => (k === 'appreciation' || k === 'rateLater' ? base.homes.length > 0 && (k === 'appreciation' || base.homes.some(h => h.rateType === 'variable')) : k !== 'partnerGrowth' || base.partner));
  const what = `every guess about the years ahead ${kind === 'pessimistic' ? 'against you' : 'in your favour'}: ${keys.map(k => `${OUTLOOK_LABELS[k]} ${ptsText(o[k])}`).join(', ')} a year, market assumptions`;
  return { name: kind === 'pessimistic' ? 'Pessimistic outlook' : 'Optimistic outlook', what, market: true, changes };
}

/** Renames a scenario; an empty name keeps the old one. */
export const renameScenario = (st: ScenarioState, id: string, name: string): ScenarioState => (!name.trim() ? st : {
  ...st, list: st.list.map(s => (s.id === id ? { ...s, name: uniqueName(st, name, id) } : s)),
});

/**
 * Makes a scenario the baseline. Its inputs become the baseline's, and the old baseline takes its place
 * in the list as a scenario (named `oldName`, made unique), so nothing is lost. Every other scenario keeps
 * the plan it runs: its changes are worked out again against the new baseline. The new baseline is
 * active; in the compare list the two swap places. null when the id is not a scenario.
 */
export function promoteScenario(base: Inputs, st: ScenarioState, id: string, oldName = 'Previous baseline'): { base: Inputs; st: ScenarioState } | null {
  const s = findScenario(st, id);
  if (!s) return null;
  const next = applyScenario(base, s);
  const list = st.list.map(o => (o.id === id
    ? { id, name: uniqueName(st, oldName, id), changes: diffInputs(next, base) }
    : { ...o, changes: diffInputs(next, applyScenario(base, o)) }));
  const swap = (c: string) => (c === BASE ? id : c === id ? BASE : c);
  return { base: next, st: { list, active: BASE, compare: st.compare.map(swap).filter(c => c !== BASE) } };
}

/** Deletes a scenario; when it was active, the baseline becomes active. */
export function deleteScenario(st: ScenarioState, id: string): ScenarioState {
  return {
    list: st.list.filter(s => s.id !== id),
    active: st.active === id ? BASE : st.active,
    compare: st.compare.filter(c => c !== id),
  };
}

const exists = (st: ScenarioState, id: string) => id === BASE || !!findScenario(st, id);

/** Makes a plan active. A plan being compared that becomes active leaves the compare list; the one it replaces takes its place. */
export function setActive(st: ScenarioState, id: string): ScenarioState {
  if (!exists(st, id) || id === st.active) return st;
  const compare = st.compare.includes(id) ? st.compare.map(c => (c === id ? st.active : c)) : st.compare;
  return { ...st, active: id, compare };
}

/** Adds a plan to the comparison or takes it out. null when the comparison is full. */
export function toggleCompare(st: ScenarioState, id: string): ScenarioState | null {
  if (!exists(st, id) || id === st.active) return st;
  if (st.compare.includes(id)) return { ...st, compare: st.compare.filter(c => c !== id) };
  if (st.compare.length >= MAX_COMPARE - 1) return null;
  return { ...st, compare: [...st.compare, id] };
}

/**
 * In a scenario, the baseline is drawn next to it: added to the comparison (first) unless it is there
 * already, the comparison is full, or `off` (the user took it out). On the baseline: unchanged.
 */
export function withBaseline(st: ScenarioState, off = false): ScenarioState {
  if (off || st.active === BASE || st.compare.includes(BASE)) return st;
  if (st.compare.filter(c => c !== st.active).length >= MAX_COMPARE - 1) return st;
  return { ...st, compare: [BASE, ...st.compare] };
}

/** The plans shown together, the active one first. */
export const shownPlans = (st: ScenarioState): string[] => [st.active, ...st.compare.filter(c => c !== st.active && exists(st, c))];

// ---- loading ----

const str = (x: unknown, max: number): x is string => typeof x === 'string' && x.length > 0 && x.length <= max;
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : null);
const isoDate = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);

/** A list's changes from anything: each field checked as the item's own; unknown items and locked fields dropped. */
function sanitizeList<T extends Item>(raw: unknown, base: T[], rule: ListRule<T>): ListChanges<T> | undefined {
  const r = obj(raw);
  if (!r) return undefined;
  const out: ListChanges<T> = {}, edit: Record<string, Partial<T>> = {};
  for (const [id, e] of Object.entries(obj(r.edit) ?? {})) {
    const b = base.find(x => x.id === id), fields = obj(e);
    if (!b || !fields) continue;
    const locked = new Set(rule.locked(b)), clean = rule.sanitize({ ...b, ...fields }, b);
    const d = Object.fromEntries(Object.keys(fields).filter(k => !locked.has(k) && k in clean).map(k => [k, field(clean, k)]));
    if (Object.keys(d).length) edit[id] = d as Partial<T>;
  }
  if (Object.keys(edit).length) out.edit = edit;
  const used = new Set<string | undefined>(base.map(x => x.id));
  const add = (Array.isArray(r.add) ? r.add : []).slice(0, 20).map(x => rule.sanitize(x)).filter(x => rule.addable(x)).map(x => {
    const id = x.id && !used.has(x.id) ? x.id : freeId(rule.prefix, used);
    used.add(id);
    return { ...x, id };
  });
  if (add.length) out.add = add;
  const remove = (Array.isArray(r.remove) ? r.remove : []).filter((x): x is string => typeof x === 'string' && base.some(b => b.id === x && !rule.keep(b)));
  if (remove.length) out.remove = [...new Set(remove)];
  return Object.keys(out).length ? out : undefined;
}

/**
 * Valid scenarios from anything (localStorage, the cloud, a backup file). Each change is checked like
 * an input of the baseline: a value out of bounds falls back to the baseline's. Unknown inputs, inputs
 * of today and changes to items the baseline no longer has are dropped.
 */
export function sanitizeScenarios(raw: unknown, base: Inputs): ScenarioState {
  const r = obj(raw) ?? {};
  const shared = new Set<Key>(sharedKeys(base));
  let st = emptyScenarios();
  for (const x of Array.isArray(r.list) ? r.list : []) {
    if (st.list.length >= MAX_SCENARIOS) break;
    const o = obj(x);
    if (!o || !str(o.id, 40) || o.id === BASE || findScenario(st, o.id)) continue;
    const c = migrateInputs(obj(o.changes) ?? {}); // a change saved by an older version (e.g. depotMode)
    const keys = SCALAR_KEYS.filter(k => k in c && !shared.has(k));
    const clean = sanitizeInputs({ ...base, ...Object.fromEntries(keys.map(k => [k, c[k]])) }, base);
    const changes = Object.fromEntries(keys.map(k => [k, clean[k]])) as Changes;
    const homes = sanitizeList(c.homes, base.homes, RULES.homes), career = sanitizeList(c.career, base.career, RULES.career);
    const pCareer = sanitizeList(c.partnerCareer, base.partnerCareer ?? [], RULES.partnerCareer);
    if (homes) changes.homes = homes;
    if (career) changes.career = career;
    if (pCareer) changes.partnerCareer = pCareer;
    const kids = obj(c.children);
    if (kids) {
      const dates = (a: unknown) => (Array.isArray(a) ? a.filter(isoDate).slice(0, 12) : []);
      const k = diffChildren(base, applyChildren(base, { add: dates(kids.add), remove: dates(kids.remove) }));
      if (k) changes.children = k;
    }
    st = { ...st, list: [...st.list, { id: o.id, name: uniqueName(st, typeof o.name === 'string' ? o.name : ''), changes }] };
  }
  const active = typeof r.active === 'string' && exists(st, r.active) ? r.active : BASE;
  const compare = (Array.isArray(r.compare) ? r.compare : [])
    .filter((c, i, a): c is string => typeof c === 'string' && c !== active && exists(st, c) && a.indexOf(c) === i)
    .slice(0, MAX_COMPARE - 1);
  return { ...st, active, compare };
}
