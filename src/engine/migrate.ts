// Upgrades inputs saved by older versions of the app.
import type { Home } from './types';
import { HOME_DEFAULTS } from './defaults';

/** Housing keys of v1/v2.1, when there was one optional purchase and no sale. */
const LEGACY_HOME_KEYS = [
  'buyYear', 'price', 'downPct', 'mortgagePct', 'mortgageRate', 'bidrag', 'mortgageTerm', 'ioYears',
  'bankRate', 'bankTerm', 'appreciation', 'ownerCosts', 'maintenance', 'utilities', 'landShare', 'grundPromille', 'otherClosing',
] as const;

/**
 * Converts the old flat housing inputs (`buy`, `price`, …) into `homes`. The old price and other
 * buying costs were amounts in the purchase year; homes take today's money, so they are deflated
 * (price by home price growth, costs by inflation) to buy at exactly the same amounts as before.
 * Returns the input unchanged when it is already in the new shape.
 */
export function migrateInputs(raw: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(raw.homes) || !('buy' in raw)) return raw;
  const out: Record<string, unknown> = { ...raw };
  const num = (k: string, d: number) => (typeof raw[k] === 'number' && Number.isFinite(raw[k]) ? (raw[k] as number) : d);
  if (raw.buy === true) {
    const home: Home = { ...HOME_DEFAULTS, name: 'Home 1' };
    const w = home as unknown as Record<string, unknown>;
    for (const k of LEGACY_HOME_KEYS) if (typeof raw[k] === 'number') w[k] = raw[k];
    const years = home.buyYear - num('startYear', home.buyYear);
    home.price /= Math.pow(1 + home.appreciation, years);
    home.otherClosing /= Math.pow(1 + num('inflation', 0), years);
    out.homes = [home];
  } else {
    out.homes = [];
  }
  delete out.buy;
  for (const k of LEGACY_HOME_KEYS) delete out[k];
  return out;
}
