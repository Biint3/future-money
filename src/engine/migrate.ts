// Upgrades inputs saved by older versions of the app, oldest step first.
import type { Home } from './types';
import { HOME_DEFAULTS } from './defaults';

type Raw = Record<string, unknown>;
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const jan1 = (y: number) => `${String(Math.round(y)).padStart(4, '0')}-01-01`;

/** Housing keys of v1/v2.1, when there was one optional purchase and no sale. */
const LEGACY_HOME_KEYS = [
  'buyYear', 'price', 'downPct', 'mortgagePct', 'mortgageRate', 'bidrag', 'mortgageTerm', 'ioYears',
  'bankRate', 'bankTerm', 'appreciation', 'ownerCosts', 'maintenance', 'utilities', 'landShare', 'grundPromille', 'otherClosing',
] as const;

/**
 * v1/v2.1 → v2.2: the flat housing inputs (`buy`, `price`, …) become `homes`. The old price and
 * other buying costs were amounts in the purchase year; homes take today's money, so they are
 * deflated (price by home price growth, costs by inflation) to buy at the same amounts as before.
 */
function singlePurchaseToHomes(raw: Raw): Raw {
  if (Array.isArray(raw.homes) || !('buy' in raw)) return raw;
  const out: Raw = { ...raw };
  if (raw.buy === true) {
    const home = { ...HOME_DEFAULTS, name: 'Home 1' } as Home & Raw;
    for (const k of LEGACY_HOME_KEYS) if (isNum(raw[k])) home[k] = raw[k];
    const buyYear = isNum(raw.buyYear) ? raw.buyYear : 2028;
    const years = buyYear - (isNum(raw.startYear) ? raw.startYear : buyYear);
    home.price /= Math.pow(1 + home.appreciation, years);
    home.otherClosing /= Math.pow(1 + (isNum(raw.inflation) ? raw.inflation : 0), years);
    home.buyDate = jan1(buyYear);
    delete home.buyYear;
    out.homes = [home];
  } else {
    out.homes = [];
  }
  delete out.buy;
  for (const k of LEGACY_HOME_KEYS) delete out[k];
  return out;
}

/**
 * v2.2 → v3 (dated timeline): a start year and an age at start become a birth date (1 January of
 * the year you were born, the old model's assumption), and purchase and sale years become
 * 1 January of those years. The plan now starts today, so the start year itself is dropped.
 */
function yearsToDates(raw: Raw): Raw {
  const out: Raw = { ...raw };
  if (isNum(raw.startYear) && isNum(raw.startAge) && !('birthDate' in raw)) out.birthDate = jan1(raw.startYear - raw.startAge);
  delete out.startYear; delete out.startAge;
  if (Array.isArray(raw.homes)) {
    out.homes = raw.homes.map(h => {
      if (!h || typeof h !== 'object') return h;
      const o: Raw = { ...(h as Raw) };
      if (isNum(o.buyYear) && !('buyDate' in o)) o.buyDate = jan1(o.buyYear);
      if (isNum(o.sellYear) && !('sellDate' in o)) o.sellDate = jan1(o.sellYear);
      delete o.buyYear; delete o.sellYear;
      return o;
    });
  }
  return out;
}

/** Brings saved inputs of any earlier version to the current shape. Current input passes unchanged. */
export function migrateInputs(raw: Raw): Raw {
  return withThings(depotShare(take53Choice(yearsToDates(singlePurchaseToHomes(raw)))));
}

/** The § 53 A payout was briefly a switch (take it out before moving); now a choice. */
function take53Choice(raw: Raw): Raw {
  if (!('take53OnMove' in raw)) return raw;
  const out: Raw = { ...raw };
  if (raw.take53OnMove === true && !('take53' in raw)) out.take53 = 'move';
  delete out.take53OnMove;
  return out;
}

/** The investment account was taxed one way or the other (`depotMode`); now a share is taxed yearly. */
function depotShare(raw: Raw): Raw {
  if (!('depotMode' in raw)) return raw;
  const out: Raw = { ...raw };
  if (!('depotLager' in raw)) out.depotLager = raw.depotMode === 'realisation' ? 0 : 1;
  delete out.depotMode;
  return out;
}

/** Saved before things you own were in the plan: none. Only for whole inputs (a scenario's changes have no homes). */
function withThings(raw: Raw): Raw {
  if (Array.isArray(raw.things) || !Array.isArray(raw.homes)) return raw;
  return { ...raw, things: [] };
}
