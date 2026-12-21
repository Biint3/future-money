// The Danish amounts of a year: its own file when there is one, else the newest one indexed from its year.
import { DK_2026, type DkRates } from './rates-2026';
import { DK_2027 } from './rates-2027';

/** Every year with its own amounts, oldest first. A new year: its file, and a line here. */
const YEARS: DkRates[] = [DK_2026, DK_2027];
/** The newest income year with its own amounts. */
export const DK_NEWEST = YEARS[YEARS.length - 1].baseYear;

/**
 * The rates of `year`, and the indexation to apply to their amounts. `f` is the plan's indexation since 2026 (the
 * year every country's `f` counts from): (1 + rate)^(year − 2026), so from a newer file it is the same rate over
 * fewer years. Without a year: 2026's.
 */
export function dkRates(year: number | undefined, f: number): { R: DkRates; f: number } {
  if (year === undefined) return { R: DK_2026, f };
  let R = YEARS[0];
  for (const y of YEARS) if (y.baseYear <= year) R = y;
  if (R === DK_2026 || f <= 0) return { R, f };
  return { R, f: Math.pow(f, (year - R.baseYear) / (year - DK_2026.baseYear)) };
}
