// Export and import: everything the app saves (inputs, scenarios, display settings, check-ins, saved plans) as one
// JSON file the person keeps. Pure: no DOM, unit-tested.
import type { Inputs } from '../engine';
import { sanitizeScenarios, type ScenarioState } from './scenarios';
import { MAX_PLANS, sanitizeTrack, upsertCheckIn, type Track } from './tracking';

export const BACKUP_APP = 'future-money';
export const BACKUP_VERSION = 1;

/** The file's contents: a marker, the date written, and the saved state. */
export function backupText(s: { cur: string; real: boolean; inp: Inputs; scen: ScenarioState; track: Track }, today: string): string {
  return JSON.stringify({ app: BACKUP_APP, v: BACKUP_VERSION, exported: today, cur: s.cur, real: s.real, inp: s.inp, scen: s.scen, track: s.track }, null, 1);
}

/** "future-money-2026-12-06.json" */
export const backupName = (today: string): string => `${BACKUP_APP}-${today}.json`;

/** `scen` is null when the file has no scenarios (written before scenarios existed, or a bare inputs object). */
export interface Backup { cur: 'EUR' | 'DKK'; real: boolean; inp: Inputs; scen: ScenarioState | null; track: Track; exported: string | null }

/**
 * Reads a backup file. Accepts this app's export, and also a bare inputs object (as saved by older
 * versions or written by hand). Returns an error message instead when it cannot be read.
 */
export function parseBackup(text: string, sanitizeInputs: (x: unknown) => Inputs): Backup | { error: string } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { error: 'That file is not a JSON file exported from this app.' }; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'That file has no saved plan in it.' };
  const o = raw as Record<string, unknown>;
  if (o.app !== undefined && o.app !== BACKUP_APP) return { error: 'That file was exported by another app.' };
  if (typeof o.v === 'number' && o.v > BACKUP_VERSION) return { error: 'That file comes from a newer version of this app. Reload the page and try again.' };
  // this app's export has `inp`; a bare inputs object has the input fields at the top
  const inpRaw = o.inp && typeof o.inp === 'object' ? o.inp : ('birthDate' in o || 'salary' in o ? o : null);
  if (!inpRaw) return { error: 'That file has no inputs in it.' };
  const inp = sanitizeInputs(inpRaw);
  return {
    cur: o.cur === 'DKK' ? 'DKK' : 'EUR',
    real: typeof o.real === 'boolean' ? o.real : true,
    inp,
    scen: o.scen && typeof o.scen === 'object' ? sanitizeScenarios(o.scen, inp) : null,
    track: sanitizeTrack(o.track, sanitizeInputs),
    exported: typeof o.exported === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.exported) ? o.exported : null,
  };
}

/**
 * Check-ins and plans from a file added to the ones already here: a check-in on the same date is
 * replaced by the file's, a plan already here (same id) is kept once, and at most MAX_PLANS are kept
 * (the most recently saved).
 */
export function mergeTrack(here: Track, file: Track): Track {
  let t: Track = { ...here };
  for (const c of file.checkins) t = upsertCheckIn(t, c);
  const ids = new Set(here.plans.map(p => p.id));
  const plans = [...here.plans, ...file.plans.filter(p => !ids.has(p.id))];
  const kept = plans.length <= MAX_PLANS ? plans
    : [...plans].sort((a, b) => (a.savedOn < b.savedOn ? 1 : a.savedOn > b.savedOn ? -1 : 0)).slice(0, MAX_PLANS)
      .sort((a, b) => plans.indexOf(a) - plans.indexOf(b));
  return { ...t, plans: kept };
}
