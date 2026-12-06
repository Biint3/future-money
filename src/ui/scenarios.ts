// Scenarios: the baseline plan and any number of what-ifs. A scenario keeps only the inputs it
// changes; everything else follows the baseline, so a change to the baseline reaches every scenario
// that did not change that input itself. What is true today (the plan's start date, dates of birth,
// balances, the value and loans of homes owned today, children already born) always comes from the
// baseline: there is one today and many futures. Pure: no DOM, unit-tested.
import { DEFAULTS, type Home, type Inputs } from '../engine';
import { sanitizeInputs } from './schema';

/** The id that names the baseline in `active` and `compare`. */
export const BASE = 'base';
export const BASE_NAME = 'Baseline';

/** At most this many scenarios besides the baseline. */
export const MAX_SCENARIOS = 8;
/** At most this many plans on one chart and in one table: the active one and up to three others. */
export const MAX_COMPARE = 4;
export const NAME_MAX = 40;

/** One what-if: its name and the inputs it changes from the baseline (whole lists for homes, work changes and children). */
export interface Scenario { id: string; name: string; changes: Partial<Inputs> }

export interface ScenarioState {
  list: Scenario[];
  /** The plan being edited and shown: BASE or a scenario's id. */
  active: string;
  /** Other plans drawn and tabulated next to the active one (BASE or ids), at most MAX_COMPARE − 1. */
  compare: string[];
}

export const emptyScenarios = (): ScenarioState => ({ list: [], active: BASE, compare: [] });

type Key = keyof Inputs;
const INPUT_KEYS = Object.keys(DEFAULTS) as Key[];

/** Inputs that describe today, always the baseline's. The partner's only when the baseline has one (a scenario may add a partner). */
const TODAY_KEYS: Key[] = ['startDate', 'birthDate', 'cash', 'ask', 'depot', 'pension', 'alderNow', 'eurDkk'];
const PARTNER_TODAY_KEYS: Key[] = ['partnerBirth', 'partnerPension'];
export const sharedKeys = (base: Inputs): Key[] => (base.partner ? [...TODAY_KEYS, ...PARTNER_TODAY_KEYS] : TODAY_KEYS);

/** Of a home owned today: its value today, what it cost and the loans as they stand. The rest (use, costs, refinancing, selling) a scenario may change. */
export const TODAY_HOME_KEYS = [
  'country', 'price', 'basis', 'mortgageDebt', 'bankDebt', 'mortgageRate', 'bidrag', 'mortgageTerm', 'ioYears',
  'rateType', 'resetYears', 'bankRate', 'bankTerm',
] as const satisfies readonly (keyof Home)[];

/** Market assumptions: a scenario may change them, but then it no longer compares plans under the same markets. */
export const MARKET_KEYS: Key[] = ['inflation', 'eqReturn', 'eqVol', 'penReturn', 'penVol', 'cashRate', 'swr', 'retCorr', 'homeVol', 'homeCorr', 'rateVol'];

const clone = <T>(x: T): T => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return Number.isNaN(a) && Number.isNaN(b);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every(k => k in b && deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * A scenario's homes with today's facts from the baseline: its k-th home owned today takes the value
 * and loans of the baseline's k-th home owned today. Homes owned today that the baseline does not have
 * are dropped, and the baseline's that the scenario lacks are added at the end: you own what you own.
 */
export function homesWithToday(base: Home[], scen: Home[]): Home[] {
  const now = base.filter(h => h.ownedNow);
  let k = 0;
  const out = scen.flatMap((h): Home[] => {
    if (!h.ownedNow) return [clone(h)];
    const b = now[k++];
    if (!b) return [];
    const t = Object.fromEntries(TODAY_HOME_KEYS.map(key => [key, b[key]]));
    return [{ ...clone(h), ...t }];
  });
  return [...out, ...now.slice(k).map(clone)];
}

/** A scenario's children: those already born from the baseline, planned ones from the scenario. */
export const childrenWithToday = (base: Inputs, scen: string[]): string[] =>
  [...base.children.filter(d => d <= base.startDate), ...scen.filter(d => d > base.startDate)].sort();

/** The value an input has in a scenario that sets it to `v`. */
function applied<K extends Key>(base: Inputs, k: K, v: Inputs[K]): Inputs[K] {
  if (k === 'homes') return homesWithToday(base.homes, v as Home[]) as Inputs[K];
  if (k === 'children') return childrenWithToday(base, v as string[]) as Inputs[K];
  return clone(v);
}

/** The inputs a scenario runs with: the baseline, its changes, and today from the baseline. */
export function applyScenario(base: Inputs, s: Scenario | undefined): Inputs {
  const out = clone(base);
  if (!s) return out;
  const shared = new Set(sharedKeys(base));
  for (const k of Object.keys(s.changes) as Key[]) {
    if (!INPUT_KEYS.includes(k) || shared.has(k)) continue;
    (out as unknown as Record<Key, unknown>)[k] = applied(base, k, s.changes[k] as never);
  }
  return out;
}

/** The inputs that differ between the baseline and a scenario's full inputs: what that scenario changes. */
export function diffInputs(base: Inputs, edited: Inputs): Partial<Inputs> {
  const shared = new Set(sharedKeys(base)), out: Partial<Record<Key, unknown>> = {};
  for (const k of INPUT_KEYS) {
    if (shared.has(k) || !(k in edited)) continue;
    if (!deepEqual(base[k], applied(base, k, edited[k] as never))) out[k] = clone(edited[k]);
  }
  return out as Partial<Inputs>;
}

/** The inputs a scenario really changes (an override equal to the baseline is not a change), in form order. */
export function changedKeys(base: Inputs, s: Scenario): Key[] {
  const I = applyScenario(base, s);
  return INPUT_KEYS.filter(k => k in s.changes && !deepEqual(base[k], I[k]));
}

/** Market assumptions a scenario changes: shown as a warning, since the plans no longer face the same markets. */
export const marketChanges = (base: Inputs, s: Scenario): Key[] => changedKeys(base, s).filter(k => MARKET_KEYS.includes(k));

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
 * back to the baseline's value removes that change. Inputs that describe today are not changed in a scenario.
 */
export function commitEdit(base: Inputs, st: ScenarioState, edited: Inputs): { base: Inputs; st: ScenarioState } {
  if (st.active === BASE || !findScenario(st, st.active)) return { base: edited, st };
  return { base, st: { ...st, list: st.list.map(s => (s.id === st.active ? { ...s, changes: diffInputs(base, edited) } : s)) } };
}

/** Puts one input of a scenario back to the baseline's. */
export const revertInput = (st: ScenarioState, id: string, k: Key): ScenarioState => ({
  ...st,
  list: st.list.map(s => {
    if (s.id !== id || !(k in s.changes)) return s;
    const changes = { ...s.changes };
    delete changes[k];
    return { ...s, changes };
  }),
});

/**
 * A new scenario, made active: a copy of `from` (BASE: no changes yet, or a scenario's changes) named
 * `name`, or from `changes` when given (a saved plan tried as a scenario). null when MAX_SCENARIOS are kept.
 */
export function addScenario(st: ScenarioState, id: string, name: string, from: string = BASE, changes?: Partial<Inputs>): ScenarioState | null {
  if (st.list.length >= MAX_SCENARIOS || id === BASE || findScenario(st, id)) return null;
  const s: Scenario = { id, name: uniqueName(st, name), changes: clone(changes ?? findScenario(st, from)?.changes ?? {}) };
  return { ...st, list: [...st.list, s], active: id };
}

/** "Copy of Retire at 60" for Duplicate. */
export const copyName = (st: ScenarioState, id: string): string => uniqueName(st, `Copy of ${planName(st, id)}`);

/** A saved plan's inputs as a new scenario: what they change from today's baseline (today's facts stay the baseline's). */
export const scenarioFromPlan = (st: ScenarioState, base: Inputs, id: string, name: string, inputs: Inputs): ScenarioState | null =>
  addScenario(st, id, name, BASE, diffInputs(base, inputs));

/** Renames a scenario; an empty name keeps the old one. */
export const renameScenario = (st: ScenarioState, id: string, name: string): ScenarioState => (!name.trim() ? st : {
  ...st, list: st.list.map(s => (s.id === id ? { ...s, name: uniqueName(st, name, id) } : s)),
});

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

/** The plans shown together, the active one first. */
export const shownPlans = (st: ScenarioState): string[] => [st.active, ...st.compare.filter(c => c !== st.active && exists(st, c))];

const str = (x: unknown, max: number): x is string => typeof x === 'string' && x.length > 0 && x.length <= max;

/**
 * Valid scenarios from anything (localStorage, the cloud, a backup file). Each change is checked like
 * an input of the baseline: a value out of bounds falls back to the baseline's. Unknown inputs and
 * inputs of today are dropped.
 */
export function sanitizeScenarios(raw: unknown, base: Inputs): ScenarioState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const shared = new Set(sharedKeys(base));
  let st = emptyScenarios();
  for (const x of Array.isArray(r.list) ? r.list : []) {
    if (st.list.length >= MAX_SCENARIOS) break;
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    if (!str(o.id, 40) || o.id === BASE || findScenario(st, o.id)) continue;
    const c = (o.changes && typeof o.changes === 'object' && !Array.isArray(o.changes) ? o.changes : {}) as Record<string, unknown>;
    const keys = (Object.keys(c) as Key[]).filter(k => INPUT_KEYS.includes(k) && !shared.has(k));
    const clean = sanitizeInputs({ ...base, ...Object.fromEntries(keys.map(k => [k, c[k]])) }, base);
    const changes = Object.fromEntries(keys.map(k => [k, clean[k]])) as Partial<Inputs>;
    st = { ...st, list: [...st.list, { id: o.id, name: uniqueName(st, typeof o.name === 'string' ? o.name : ''), changes }] };
  }
  const active = typeof r.active === 'string' && exists(st, r.active) ? r.active : BASE;
  const compare = (Array.isArray(r.compare) ? r.compare : [])
    .filter((c, i, a): c is string => typeof c === 'string' && c !== active && exists(st, c) && a.indexOf(c) === i)
    .slice(0, MAX_COMPARE - 1);
  return { ...st, active, compare };
}
