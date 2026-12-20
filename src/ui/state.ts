// App state: inputs, scenarios, display settings and plan-vs-reality tracking. Saved in this browser
// (localStorage) and, signed in to an account (plan.kontoro.app's own, or Claude's), in that account (cloud.ts).
//
// S.inp is the plan being edited and shown: the baseline, or the active scenario applied to it. The
// form, the charts and every edit work on S.inp; save() turns an edit of a scenario into that
// scenario's changes (scenarios.ts) and keeps S.base, the baseline, as what is stored.
import { DEFAULTS, todayIso, type Inputs } from '../engine';
import { makeView, type Currency, type View } from './format';
import { freeId, sanitizeInputs, withIds } from './schema';
import { BASE, activeInputs, commitEdit, emptyScenarios, findScenario, planName, sanitizeScenarios, setActive, type ScenarioState } from './scenarios';
import { emptyTrack, sanitizeTrack, type Track } from './tracking';

export interface AppState {
  cur: Currency; real: boolean;
  /** The baseline plan's inputs (what is stored as `inp`). */
  base: Inputs;
  /** The inputs of the plan being edited and shown: the baseline, or the active scenario applied to it. */
  inp: Inputs;
  /** What-ifs on the baseline, the active plan and the plans compared (scenarios.ts). */
  scen: ScenarioState;
  track: Track;
  /** When the state last changed (ms since 1970); decides between the browser and the cloud copy. */
  savedAt: number;
}

/** The part that is saved, in the browser and the cloud; `inp` is the baseline. */
export interface Saved { cur: Currency; real: boolean; inp: Inputs; scen: ScenarioState; track: Track; savedAt: number }

const KEY = 'nw-proj-v1';
const HISTORY_MAX = 50;

/** The plan always starts today: balances are entered as of today. */
export const TODAY = todayIso();
export const freshInputs = (): Inputs => ({ ...DEFAULTS, homes: withIds(DEFAULTS.homes.map(h => ({ ...h })), 'h'), career: withIds(DEFAULTS.career.map(c => ({ ...c })), 'c'), things: withIds(DEFAULTS.things.map(t => ({ ...t })), 't'), startDate: TODAY });
/** Valid inputs from anything, starting today. */
export const inputsFrom = (raw: unknown): Inputs => sanitizeInputs({ ...(raw && typeof raw === 'object' ? raw : {}), startDate: TODAY }, freshInputs());

/** A valid saved state from anything (localStorage, the cloud). */
export function sanitizeSaved(raw: unknown): Saved {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Saved, unknown>>;
  const inp = inputsFrom(s.inp);
  return {
    cur: s.cur === 'DKK' ? 'DKK' : 'EUR',
    real: typeof s.real === 'boolean' ? s.real : true,
    inp,
    scen: sanitizeScenarios(s.scen, inp),
    track: sanitizeTrack(s.track, inputsFrom),
    savedAt: typeof s.savedAt === 'number' && Number.isFinite(s.savedAt) ? s.savedAt : 0,
  };
}

const fromSaved = (s: Saved): AppState => ({ cur: s.cur, real: s.real, base: s.inp, inp: activeInputs(s.inp, s.scen), scen: s.scen, track: s.track, savedAt: s.savedAt });

function load(): AppState {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && saved.inp) return fromSaved(sanitizeSaved(saved));
  } catch { /* corrupt or blocked storage: start from defaults */ }
  const inp = freshInputs();
  return { cur: 'EUR', real: true, base: inp, inp, scen: emptyScenarios(), track: emptyTrack(), savedAt: 0 };
}

export const S: AppState = load();
/** Undo steps: the baseline and scenarios (with the active plan) before a change, as JSON. */
/** Undo steps. `track`: the check-ins and plans before a step that changed them too (most steps don't). */
const hist: { snap: string; what: string; track?: string }[] = [];

/** Called after every save (the cloud copy listens). */
export const saveListeners = new Set<() => void>();

export const savedPart = (): Saved => ({ cur: S.cur, real: S.real, inp: S.base, scen: S.scen, track: S.track, savedAt: S.savedAt });

function writeLocal(): void {
  try { localStorage.setItem(KEY, JSON.stringify(savedPart())); } catch { /* storage full or blocked */ }
}

/** Whether a scenario (not the baseline) is being edited. */
export const inScenario = (): boolean => S.scen.active !== BASE && !!findScenario(S.scen, S.scen.active);

/** The plan being edited and shown, named: "Baseline" or the scenario's name. */
export const activeName = (): string => planName(S.scen, S.scen.active);
/** A plan's name by id. */
export const planNameOf = (id: string): string => planName(S.scen, id);

/**
 * Takes S.inp as the active plan's inputs: the baseline itself, or the active scenario's changes
 * (what differs from the baseline; inputs of today stay the baseline's, so S.inp is re-applied).
 */
function sync(): void {
  if (!inScenario()) { S.base = S.inp; return; }
  S.scen = commitEdit(S.base, S.scen, S.inp).st;
  S.inp = activeInputs(S.base, S.scen);
}

export function save(): void {
  sync();
  S.savedAt = Date.now();
  writeLocal();
  saveListeners.forEach(f => f());
}

/** Replaces the state with a copy from elsewhere (the cloud), keeping its save time. */
export function adopt(s: Saved): void {
  Object.assign(S, fromSaved(s));
  writeLocal();
}

/** Re-applies the active scenario after S.base or S.scen changed directly. */
export function reapply(): void {
  S.inp = activeInputs(S.base, S.scen);
}

/** Shows and edits another plan (no Undo step: switching changes nothing). */
export function switchPlan(id: string): void {
  S.scen = setActive(S.scen, id);
  reapply();
  save();
}

/** Changes the baseline itself whatever plan is active (today's balances are the baseline's). */
export function editBaseline(f: (b: Inputs) => Inputs): void {
  S.base = f(S.base);
  reapply();
}

/** Replaces the baseline (a loaded plan, an import) and makes it the active plan. */
export function loadIntoBaseline(I: Inputs): void {
  S.scen = setActive(S.scen, BASE);
  S.base = S.inp = I;
}

/** An id for a new home ('h'), work change ('c') or partner's work change ('p') used by no plan: the baseline's or any scenario's own items. */
export function newItemId(prefix: 'h' | 'c' | 'p'): string {
  const list = prefix === 'h' ? 'homes' : prefix === 'c' ? 'career' : 'partnerCareer';
  const items: { id?: string }[] = [...(S.base[list] ?? []), ...(S.inp[list] ?? []), ...S.scen.list.flatMap(s => (s.changes[list]?.add ?? []) as { id?: string }[])];
  const used = items.map(x => x.id);
  return freeId(prefix, used);
}

/** Call before changing S.inp, S.base or S.scen so the change can be undone; `what` names it for the Undo button. */
export function pushHistory(what = 'the last change', here = true, withTrack = false): void {
  const where = here && inScenario() ? ` in "${activeName()}"` : '';
  hist.push({ snap: JSON.stringify({ inp: S.base, scen: S.scen }), what: what + where, ...(withTrack ? { track: JSON.stringify(S.track) } : {}) });
  if (hist.length > HISTORY_MAX) hist.shift();
}

/** Whether there is something to undo. */
export const canUndo = (): boolean => hist.length > 0;

/** What Undo would undo, e.g. "the change to Salary"; null when there is nothing. */
export const undoWhat = (): string | null => hist.at(-1)?.what ?? null;

/** Undoes the last change; the plan active then becomes active again. */
export function undo(): boolean {
  const h = hist.pop();
  if (!h) return false;
  const snap = JSON.parse(h.snap) as { inp: unknown; scen: unknown };
  S.base = inputsFrom(snap.inp);
  S.scen = sanitizeScenarios(snap.scen, S.base);
  if (h.track) S.track = sanitizeTrack(JSON.parse(h.track), inputsFrom);
  reapply();
  return true;
}

/** Reset: the baseline goes back to the example inputs; in a scenario, its changes are cleared. */
export function resetInputs(): void {
  if (inScenario()) {
    pushHistory('clearing the changes');
    S.scen = { ...S.scen, list: S.scen.list.map(s => (s.id === S.scen.active ? { ...s, changes: {} } : s)) };
    reapply();
    return;
  }
  pushHistory('Reset to defaults');
  S.base = S.inp = freshInputs();
}

export const view = (): View => makeView(S.cur, S.real, S.inp.eurDkk);
