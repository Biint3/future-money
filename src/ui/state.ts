// App state: inputs and display settings, saved in this browser only (localStorage), with undo.
import { DEFAULTS, type Inputs } from '../engine';
import { makeView, type Currency, type View } from './format';
import { sanitizeInputs } from './schema';

export interface AppState { cur: Currency; real: boolean; inp: Inputs }

const KEY = 'nw-proj-v1';
const HISTORY_MAX = 50;

function load(): AppState {
  const s: AppState = { cur: 'EUR', real: true, inp: { ...DEFAULTS } };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<AppState> | null;
    if (saved && saved.inp) {
      if (saved.cur === 'EUR' || saved.cur === 'DKK') s.cur = saved.cur;
      if (typeof saved.real === 'boolean') s.real = saved.real;
      s.inp = sanitizeInputs(saved.inp);
    }
  } catch { /* corrupt or blocked storage: start from defaults */ }
  return s;
}

export const S: AppState = load();
const hist: string[] = [];

export function save(): void {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full or blocked */ }
}

/** Call before changing S.inp so the change can be undone. */
export function pushHistory(): void {
  hist.push(JSON.stringify(S.inp));
  if (hist.length > HISTORY_MAX) hist.shift();
}

export function undo(): boolean {
  const h = hist.pop();
  if (!h) return false;
  S.inp = sanitizeInputs(JSON.parse(h));
  return true;
}

export function resetInputs(): void {
  pushHistory();
  S.inp = { ...DEFAULTS };
}

export const view = (): View => makeView(S.cur, S.real, S.inp.eurDkk);
