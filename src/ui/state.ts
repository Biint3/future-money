// App state: inputs, display settings and plan-vs-reality tracking. Saved in this browser
// (localStorage) and, when the page runs in Claude with a signed-in account, in that account (cloud.ts).
import { DEFAULTS, todayIso, type Inputs } from '../engine';
import { makeView, type Currency, type View } from './format';
import { sanitizeInputs } from './schema';
import { emptyTrack, sanitizeTrack, type Track } from './tracking';

export interface AppState {
  cur: Currency; real: boolean; inp: Inputs; track: Track;
  /** When the state last changed (ms since 1970); decides between the browser and the cloud copy. */
  savedAt: number;
}

/** The part that is saved, in the browser and the cloud. */
export type Saved = Pick<AppState, 'cur' | 'real' | 'inp' | 'track' | 'savedAt'>;

const KEY = 'nw-proj-v1';
const HISTORY_MAX = 50;

/** The plan always starts today: balances are entered as of today. */
export const TODAY = todayIso();
export const freshInputs = (): Inputs => ({ ...DEFAULTS, homes: DEFAULTS.homes.map(h => ({ ...h })), startDate: TODAY });
/** Valid inputs from anything, starting today. */
export const inputsFrom = (raw: unknown): Inputs => sanitizeInputs({ ...(raw && typeof raw === 'object' ? raw : {}), startDate: TODAY }, freshInputs());

/** A valid saved state from anything (localStorage, the cloud). */
export function sanitizeSaved(raw: unknown): Saved {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Saved, unknown>>;
  return {
    cur: s.cur === 'DKK' ? 'DKK' : 'EUR',
    real: typeof s.real === 'boolean' ? s.real : true,
    inp: inputsFrom(s.inp),
    track: sanitizeTrack(s.track, inputsFrom),
    savedAt: typeof s.savedAt === 'number' && Number.isFinite(s.savedAt) ? s.savedAt : 0,
  };
}

function load(): AppState {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && saved.inp) return sanitizeSaved(saved);
  } catch { /* corrupt or blocked storage: start from defaults */ }
  return { cur: 'EUR', real: true, inp: freshInputs(), track: emptyTrack(), savedAt: 0 };
}

export const S: AppState = load();
const hist: { inp: string; what: string }[] = [];

/** Called after every save (the cloud copy listens). */
export const saveListeners = new Set<() => void>();

export const savedPart = (): Saved => ({ cur: S.cur, real: S.real, inp: S.inp, track: S.track, savedAt: S.savedAt });

function writeLocal(): void {
  try { localStorage.setItem(KEY, JSON.stringify(savedPart())); } catch { /* storage full or blocked */ }
}

export function save(): void {
  S.savedAt = Date.now();
  writeLocal();
  saveListeners.forEach(f => f());
}

/** Replaces the state with a copy from elsewhere (the cloud), keeping its save time. */
export function adopt(s: Saved): void {
  Object.assign(S, s);
  writeLocal();
}

/** Call before changing S.inp so the change can be undone; `what` names the change for the Undo button. */
export function pushHistory(what = 'the last change'): void {
  hist.push({ inp: JSON.stringify(S.inp), what });
  if (hist.length > HISTORY_MAX) hist.shift();
}

/** Whether there is something to undo. */
export const canUndo = (): boolean => hist.length > 0;

/** What Undo would undo, e.g. "Salary before tax"; null when there is nothing. */
export const undoWhat = (): string | null => hist.at(-1)?.what ?? null;

export function undo(): boolean {
  const h = hist.pop();
  if (!h) return false;
  S.inp = inputsFrom(JSON.parse(h.inp));
  return true;
}

export function resetInputs(): void {
  pushHistory('Reset to defaults');
  S.inp = freshInputs();
}

export const view = (): View => makeView(S.cur, S.real, S.inp.eurDkk);
