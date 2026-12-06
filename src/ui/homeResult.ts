// The profit or loss on a home sold in the plan: everything put in (cash at purchase, every payment) against
// what came back (the sale after costs and loans, rent). Split into the price change less every cost of owning
// it (buying and selling costs, interest and bidrag, property taxes, running costs, refinancing), plus rent;
// repayments are not costs, as the sale repays what is left of the loan. Pure.
import type { RunResult, YearRow } from '../engine';

export interface HomeResult {
  /** The years owned in the plan: the first (purchase, or today) and the sale's. */
  from: number; to: number; months: number; fromToday: boolean;
  bought: number; sold: number; change: number;
  buyCosts: number; sellCosts: number; interest: number; taxes: number; running: number; refi: number; rent: number;
  /**
   * The profit or loss: what you got back (the sale after costs and loans, and any rent) less what you put
   * in (the cash at purchase, or your equity today, and every payment on the home, repayments included).
   */
  result: number; putIn: number; gotBack: number;
  /** In today's money, the loan is repaid in cheaper money: the part of the result that comes from that. */
  loanInflation: number;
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
  const buyCosts = fromToday ? 0 : dated(r0, y0.purchaseCash - y0.purchasePrice * h.downPct, h.buyDate);
  let putIn = fromToday ? flow(r0, h.price - h.mortgageDebt - h.bankDebt) : dated(r0, y0.purchaseCash, h.buyDate);
  let interest = 0, taxes = 0, running = 0, refi = 0, rent = 0, months = 0, rentInstead = 0;
  for (const r of Y.slice(first, last + 1)) {
    const y = r.homes[i];
    interest += flow(r, y.interest + y.bidrag); taxes += flow(r, y.evs + y.grund); running += flow(r, y.running);
    refi += flow(r, y.refi); rent += flow(r, y.rentIncome); months += y.months;
    putIn += flow(r, y.interest + y.bidrag + y.principal + y.evs + y.grund + y.running + y.refi);
    if (h.use === 'home') rentInstead += flow(r, res.inputs.rent * r.priceIndex * y.months);
  }
  const s = Y[last], ys = s.homes[i];
  const sold = dated(s, ys.salePrice, h.sellDate), sellCosts = dated(s, ys.saleCost, h.sellDate), change = sold - bought;
  const gotBack = dated(s, ys.saleNet, h.sellDate) + rent, result = gotBack - putIn;
  return {
    from: r0.year, to: s.year, months, fromToday, bought, sold, change, buyCosts, sellCosts, interest, taxes, running, refi, rent,
    result, putIn, gotBack,
    loanInflation: result - (change - buyCosts - sellCosts - interest - taxes - running - refi + rent),
    taxableGain: flow(s, ys.taxableGain), rentInstead,
  };
}
