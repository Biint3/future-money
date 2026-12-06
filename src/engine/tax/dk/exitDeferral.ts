// Deferral (henstand) of the Danish exit tax on shares (ABL §§ 39, 39 A; skat.dk "Skat af aktier, hvis du
// flytter fra Danmark"; Juridisk vejledning C.B.2.14.2.8). The tax on the gain when you leave is not paid
// then: it becomes a balance (henstandssaldo), interest-free, repaid as you sell the shares you left with.
// A sale repays the tax on the gain they had when you left, less the tax value of any fall in price since
// (later gains are not Danish to tax); once all of them are sold, what is left of the balance lapses.
//
// The investment account is one pool here, so a sale sells the shares you left with pro rata, and the repayment
// is that share of the balance (the share tax's two rates make this an approximation). Dividends, which
// also call for repayments, are not separate from returns in the model, so they are left out.
import type { Inputs } from '../../types';

/** A deferred exit tax: what is owed, and the shares you left with. */
export interface ExitDeferral {
  /** The henstandssaldo: deferred tax still owed, DKK. */
  balance: number;
  /** What the shares you left with are worth now (they grow with the investment account). */
  part: number;
  /** Their value now per krone of their value when you left. */
  growth: number;
  /** Their untaxed gain when you left per krone of their value then. */
  gainRatio: number;
}

export const NO_DEFERRAL: ExitDeferral = { balance: 0, part: 0, growth: 1, gainRatio: 0 };

/** Below this the balance or the shares left are taken as gone (rounding). */
const TINY = 1;

/**
 * Selling `sold` from an investment account worth `depot` (before the sale), pro rata across it: the repayment due
 * and the deferral after. The gain taxed is the one when you left, reduced by any fall in price since.
 */
export function repayOnSale(d: ExitDeferral, sold: number, depot: number): { repay: number; next: ExitDeferral } {
  if (d.balance <= 0 || d.part <= 0 || sold <= 0 || depot <= 0) return { repay: 0, next: d };
  const q = Math.min(1, sold / depot);
  // per krone of value when you left: gain then g, now g − (1 − growth) after a fall (no more after a rise)
  const kept = d.gainRatio > 0 ? Math.max(0, Math.min(1, 1 - Math.max(0, 1 - d.growth) / d.gainRatio)) : 0;
  const repay = q * d.balance * kept;
  const next = { ...d, balance: d.balance * (1 - q), part: d.part * (1 - q) };
  // all the shares you left with sold: the rest of the balance lapses
  if (next.part < TINY || next.balance < TINY) return { repay, next: { ...NO_DEFERRAL } };
  return { repay, next };
}

/**
 * Leaving Denmark with `depot` in shares and an exit tax of `tax` on `gain`: the deferral after. A balance
 * still running from an earlier move (after moving back) is added and follows the same shares from today.
 */
export function deferOnLeaving(d: ExitDeferral, tax: number, gain: number, depot: number): ExitDeferral {
  if (tax <= 0 || depot <= 0) return d;
  return { balance: d.balance + tax, part: depot, growth: 1, gainRatio: Math.min(1, Math.max(0, gain) / depot) };
}

/** Whether a plan defers the exit tax: Denmark's henstand, applied for with form 04.065. */
export const defers = (I: Inputs): boolean => I.exitDefer !== false;
