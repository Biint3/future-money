// What owning a home that is sold in the plan came to: the price change less every cost of owning it
// (buying and selling costs, interest and bidrag, property taxes, running costs, refinancing), plus any
// rent received. Loan repayments are not costs: the loan left is repaid from the sale. Pure.
import type { RunResult, YearRow } from '../engine';

export interface HomeResult {
  /** The years owned in the plan: the first (purchase, or today) and the sale's. */
  from: number; to: number; months: number; fromToday: boolean;
  bought: number; sold: number; change: number;
  buyCosts: number; sellCosts: number; interest: number; taxes: number; running: number; refi: number; rent: number;
  /** Price change less all costs, plus rent received. */
  result: number;
  /** The part of the gain taxed as income in the sale's year (0 when tax-free). */
  taxableGain: number;
  /** Renting instead at the plan's rent over the same time (0 when there is no rent, or for a let home). */
  rentInstead: number;
}

/**
 * `flow` turns a year's nominal DKK into the view's money (identity for nominal DKK); `dated` does the same
 * for an amount on a day of that year (the purchase and sale prices), defaulting to `flow`.
 */
export function homeResult(res: RunResult, i: number, flow: (r: YearRow, x: number) => number = (_r, x) => x,
  dated: (r: YearRow, x: number, iso: string) => number = (r, x) => flow(r, x)): HomeResult | null {
  const Y = res.years, h = res.inputs.homes[i];
  const last = Y.findIndex(r => r.homes[i]?.sold);
  const first = Y.findIndex(r => r.homes[i]?.owned);
  if (!h || last < 0 || first < 0 || first > last) return null;
  const r0 = Y[first], y0 = r0.homes[i], fromToday = !y0.bought;
  const bought = fromToday ? flow(r0, h.price) : dated(r0, y0.purchasePrice, h.buyDate);
  const buyCosts = fromToday ? 0 : flow(r0, y0.purchaseCash - y0.purchasePrice * h.downPct);
  let interest = 0, taxes = 0, running = 0, refi = 0, rent = 0, months = 0, rentInstead = 0;
  for (const r of Y.slice(first, last + 1)) {
    const y = r.homes[i];
    interest += flow(r, y.interest + y.bidrag); taxes += flow(r, y.evs + y.grund); running += flow(r, y.running);
    refi += flow(r, y.refi); rent += flow(r, y.rentIncome); months += y.months;
    if (h.use === 'home') rentInstead += flow(r, res.inputs.rent * r.priceIndex * y.months);
  }
  const s = Y[last], ys = s.homes[i];
  const sold = dated(s, ys.salePrice, h.sellDate), sellCosts = dated(s, ys.saleCost, h.sellDate), change = sold - bought;
  return {
    from: r0.year, to: s.year, months, fromToday, bought, sold, change, buyCosts, sellCosts, interest, taxes, running, refi, rent,
    result: change - buyCosts - sellCosts - interest - taxes - running - refi + rent,
    taxableGain: flow(s, ys.taxableGain), rentInstead,
  };
}
