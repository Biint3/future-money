/**
 * A home sent from the apartment analyzer (apartments.kontoro.app) in this page's address:
 * `#home=<base64url of UTF-8 JSON>`, the JSON `{ v: 1, from: string, home: Partial<Home>, rent?: number }`.
 * Format and field meanings: docs/HOME_LINK.md. Pure: decoding, checks and the sanitized home.
 */
import type { Home, Inputs } from '../engine/types';
import { newHome, sanitizeHome } from './schema';

export const HOME_LINK_VERSION = 1;
/** Longest hash read: a home is a few hundred characters; anything far larger is not ours. */
const MAX_LEN = 20000;

export interface HomeLink {
  home: Home;
  /** Who sent it, for the message (e.g. "the apartment analyzer"). */
  from: string;
  /** The rent of a similar flat to rent there, per month, if the sender knew it. Not applied: Housing keeps yours. */
  rent: number | null;
}

/** The base64url text after `#home=`, or null when the hash holds no home. */
export const homeLinkData = (hash: string): string | null => {
  const m = /^#?home=([A-Za-z0-9_-]+={0,2})$/.exec(hash);
  return m ? m[1] : null;
};

function decode(b64url: string): unknown {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

/**
 * The home in `hash`, made valid for the plan `I`: unknown keys dropped, bad values back to a new home's,
 * dates in the past moved to a new home's. 'none' when the hash holds no home; 'bad' when it holds one
 * that cannot be read (damaged, too long, a newer version).
 */
export function readHomeLink(hash: string, I: Inputs): HomeLink | 'none' | 'bad' {
  const data = homeLinkData(hash);
  if (data === null) return hash.startsWith('#home=') ? 'bad' : 'none';
  if (data.length > MAX_LEN) return 'bad';
  let raw: unknown;
  try { raw = decode(data); } catch { return 'bad'; }
  if (!raw || typeof raw !== 'object') return 'bad';
  const p = raw as Record<string, unknown>;
  if (p.v !== HOME_LINK_VERSION || !p.home || typeof p.home !== 'object') return 'bad';
  const base = newHome(I);
  const { id: _, ...src } = p.home as Record<string, unknown>;
  const home = sanitizeHome(src, base.name, base);
  delete home.id;
  // a purchase is in the future, and a sale after it
  if (home.ownedNow) home.ownedNow = false;
  if (home.buyDate < I.startDate) home.buyDate = base.buyDate;
  if (home.sellDate <= home.buyDate) home.sell = false;
  const rent = typeof p.rent === 'number' && Number.isFinite(p.rent) && p.rent > 0 && p.rent < 1e6 ? Math.round(p.rent) : null;
  const from = p.from === 'apartment-analyzer' ? 'the apartment analyzer' : 'a link';
  return { home, from, rent };
}
