// Plan vs. reality: check-ins (real balances on a date) and saved plans (what a plan projected,
// month by month, when it was saved). Pure: no DOM, unit-tested.
import { dayFrom, dayOf, isIsoDate, ymd, type Inputs, type RunResult } from '../engine';

/**
 * Real balances on one date, DKK nominal. `home` is the market value of homes owned, `debt` all loans, `things` the
 * value of things you own (0 in check-ins saved before they were counted).
 */
export interface CheckIn {
  id: string; date: string;
  cash: number; ask: number; depot: number; pension: number; home: number; debt: number; things: number;
  note: string;
}

/**
 * A plan saved for later comparison: its inputs, and its median-path net worth (DKK nominal) at the
 * start date and at each month end after it (point k ≥ 1 is the 1st of the k-th month after the start).
 */
export interface SavedPlan {
  id: string; name: string; savedOn: string; inputs: Inputs;
  start: string; nw: number[];
}

export interface Track { checkins: CheckIn[]; plans: SavedPlan[] }
export const emptyTrack = (): Track => ({ checkins: [], plans: [] });

/** At most this many saved plans, so the cloud copy stays well under its 256 KiB document limit. */
export const MAX_PLANS = 10;

export const checkInNetWorth = (c: CheckIn): number => c.cash + c.ask + c.depot + c.pension + c.home - c.debt + c.things;

export type Balances = Pick<CheckIn, 'cash' | 'ask' | 'depot' | 'pension' | 'home' | 'debt' | 'things'>;

/** Today's balances from the inputs: the accounts, homes owned today at today's value, their loans, and things you own. */
export function balancesToday(I: Inputs): Balances {
  const owned = I.homes.filter(h => h.ownedNow), together = I.partner && (!isIsoDate(I.partnerFrom) || I.partnerFrom <= I.startDate);
  return {
    cash: I.cash + (together ? I.partnerSavings : 0), ask: I.ask, depot: I.depot, pension: I.pension + (together ? I.partnerPension : 0),
    home: owned.reduce((s, h) => s + h.price, 0), debt: owned.reduce((s, h) => s + h.mortgageDebt + h.bankDebt, 0),
    things: (I.things ?? []).reduce((s, t) => s + t.value, 0),
  };
}

/** A check-in from the balances in the inputs, which are today's balances. */
export function checkInFromInputs(I: Inputs, id: string): CheckIn {
  return { id, date: I.startDate, ...balancesToday(I), note: '' };
}

/** Saves a run's month-end net worth with its inputs. Amounts rounded to whole kroner. */
export function planFromRun(name: string, res: RunResult, id: string): SavedPlan {
  if (!res.points.length) throw new Error('planFromRun needs a run with { points: true }');
  return {
    id, name, savedOn: res.inputs.startDate, inputs: res.inputs,
    start: res.points[0].date, nw: res.points.map(p => Math.round(p.netWorth)),
  };
}

/** Day number of a saved plan's point k. */
export function planPointDay(p: SavedPlan, k: number): number {
  if (k === 0) return dayOf(p.start);
  const s = ymd(dayOf(p.start));
  return dayFrom(s.y, s.m + k, 1);
}

/**
 * What a saved plan projected for a date: linear between its two nearest points, by days.
 * null before the plan's start or after its last point.
 */
export function planValueAt(p: SavedPlan, date: string): number | null {
  const d = dayOf(date), n = p.nw.length;
  if (!Number.isFinite(d) || n === 0 || d < dayOf(p.start) || d > planPointDay(p, n - 1)) return null;
  let lo = 0, hi = n - 1; // largest k with day(k) ≤ d
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (planPointDay(p, mid) <= d) lo = mid; else hi = mid - 1; }
  if (lo === n - 1) return p.nw[lo];
  const a = planPointDay(p, lo), b = planPointDay(p, lo + 1);
  return p.nw[lo] + (p.nw[lo + 1] - p.nw[lo]) * (d - a) / (b - a);
}

/** Adds or replaces (same date) a check-in, kept in date order. */
export function upsertCheckIn(t: Track, c: CheckIn): Track {
  const rest = t.checkins.filter(x => x.date !== c.date && x.id !== c.id);
  return { ...t, checkins: [...rest, c].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) };
}

/** Adds a plan; refuses past MAX_PLANS (returns null). */
export function addPlan(t: Track, p: SavedPlan): Track | null {
  return t.plans.length >= MAX_PLANS ? null : { ...t, plans: [...t.plans, p] };
}

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const str = (x: unknown, max = 200): x is string => typeof x === 'string' && x.length <= max;

/** Builds a valid Track from anything (localStorage, the cloud), dropping malformed entries. */
export function sanitizeTrack(raw: unknown, sanitizeInputs: (x: unknown) => Inputs): Track {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const checkins = (Array.isArray(r.checkins) ? r.checkins : []).flatMap((c): CheckIn[] => {
    if (!c || typeof c !== 'object') return [];
    const o = c as Record<string, unknown>;
    const keys = ['cash', 'ask', 'depot', 'pension', 'home', 'debt'] as const;
    if (!str(o.id) || !isIsoDate(o.date) || !keys.every(k => num(o[k]))) return [];
    return [{ id: o.id, date: o.date, cash: o.cash as number, ask: o.ask as number, depot: o.depot as number, pension: o.pension as number, home: o.home as number, debt: o.debt as number, things: num(o.things) ? o.things : 0, note: str(o.note, 500) ? o.note : '' }];
  });
  const plans = (Array.isArray(r.plans) ? r.plans : []).flatMap((p): SavedPlan[] => {
    if (!p || typeof p !== 'object') return [];
    const o = p as Record<string, unknown>;
    if (!str(o.id) || !str(o.name, 80) || !isIsoDate(o.savedOn) || !isIsoDate(o.start) || !Array.isArray(o.nw) || !o.nw.every(num)) return [];
    return [{ id: o.id, name: o.name, savedOn: o.savedOn, start: o.start, nw: o.nw as number[], inputs: sanitizeInputs(o.inputs) }];
  }).slice(0, MAX_PLANS);
  return { checkins: checkins.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)), plans };
}

/** Which copy to keep when the browser and the cloud both have one: the more recently saved. */
export function newerCopy(localSavedAt: number, cloudSavedAt: number | null): 'local' | 'cloud' | 'same' {
  if (cloudSavedAt === null) return 'local';
  return cloudSavedAt > localSavedAt ? 'cloud' : cloudSavedAt < localSavedAt ? 'local' : 'same';
}

/** A short random id for check-ins and plans. */
export const newId = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** How the latest check-in compares with a plan: the latest plan saved on or before it that covers its date. */
export interface TrackVerdict { date: string; nw: number; plan: string; projected: number; diff: number }
export function trackVerdict(t: Track): TrackVerdict | null {
  const c = t.checkins.at(-1);
  if (!c) return null;
  const covers = t.plans.filter(p => planValueAt(p, c.date) !== null);
  const before = covers.filter(p => p.savedOn <= c.date);
  const p = (before.length ? before : covers).at(-1);
  if (!p) return null;
  const nw = checkInNetWorth(c), projected = planValueAt(p, c.date)!;
  return { date: c.date, nw, plan: p.name, projected, diff: nw - projected };
}

/** A name not used by another saved plan: "Plan of 05.12.2026", then "… (2)", "… (3)". */
export function uniquePlanName(t: Track, name: string): string {
  const used = new Set(t.plans.map(p => p.name));
  if (!used.has(name)) return name;
  for (let k = 2; ; k++) if (!used.has(`${name} (${k})`)) return `${name} (${k})`;
}
