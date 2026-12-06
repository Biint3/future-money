// The profit or loss on a home sold in the plan: everything put in (cash at purchase, every payment) against
// what came back (the sale after costs, loans and any tax on the sale, rent). Split into the price change less every cost of owning
// it (buying and selling costs, interest and bidrag, property taxes, income tax on an imputed rent, running costs,
// refinancing), plus rent;
// repayments are not costs, as the sale repays what is left of the loan. The income tax the interest saved
// (Denmark: rentefradrag) comes back too. Pure.
import { dayOf, type RunResult, type YearRow } from '../engine';

export interface HomeResult {
  /** The years owned in the plan: the first (purchase, or today) and the sale's. */
  from: number; to: number; months: number; fromToday: boolean;
  bought: number; sold: number; change: number;
  buyCosts: number; sellCosts: number; interest: number; taxes: number; running: number; refi: number; rent: number;
  /** The income tax the interest and bidrag saved over the years owned (Denmark: rentefradrag). */
  relief: number;
  /** Income tax on the home's imputed rent (Switzerland's Eigenmietwert, Spain's second homes) over the years owned. */
  imputedTax: number;
  /** A tax the home's country charged on the sale (Swiss property gains tax, Spain's plusvalía municipal). */
  saleTax: number;
  /**
   * The profit or loss: what you got back (the sale after costs and loans, any rent and the tax saved on interest) less what you put
   * in (the cash at purchase, or your equity today, and every payment on the home, repayments included).
   */
  result: number; putIn: number; gotBack: number;
  /** In today's money, the loan is repaid in cheaper money: the part of the result that comes from that. */
  loanInflation: number;
  /** The part of the gain taxed as income in the sale's year (0 when tax-free). */
  taxableGain: number;
  /** Renting instead at the plan's rent over the same time (0 when there is no rent, or for a let home). */
  rentInstead: number;
  /**
   * Renting and investing instead: the cash put in at purchase, and each month what owning costs above the
   * rent (taken out where the rent costs more), invested at `investReturn` (the plan's stock return less
   * `INVEST_TAX`). `renterHas`: that portfolio on the sale day; `vsRenting`: the sale proceeds less it.
   */
  renterHas: number; vsRenting: number; investReturn: number;
}

/** Tax on the renter's investment gains, a flat rate for the comparison (Danish share income: 27% up to the threshold). */
export const INVEST_TAX = 0.27;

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
  let interest = 0, taxes = 0, imputedTax = 0, running = 0, refi = 0, rent = 0, relief = 0, months = 0, rentInstead = 0;
  for (const r of Y.slice(first, last + 1)) {
    const y = r.homes[i];
    interest += flow(r, y.interest + y.bidrag); taxes += flow(r, y.evs + y.grund); imputedTax += flow(r, y.imputedTax ?? 0); running += flow(r, y.running);
    refi += flow(r, y.refi); rent += flow(r, y.rentIncome); relief += flow(r, y.interestRelief); months += y.months;
    putIn += flow(r, y.interest + y.bidrag + y.principal + y.evs + y.grund + (y.imputedTax ?? 0) + y.running + y.refi);
    if (h.use === 'home') rentInstead += flow(r, res.inputs.rent * r.priceIndex * y.months);
  }
  const s = Y[last], ys = s.homes[i];
  const sold = dated(s, ys.salePrice, h.sellDate), sellCosts = dated(s, ys.saleCost, h.sellDate), change = sold - bought;
  const saleTax = dated(s, ys.saleTax ?? 0, h.sellDate), fromSale = dated(s, ys.saleNet, h.sellDate) - saleTax;
  const gotBack = fromSale + rent + relief, result = gotBack - putIn;
  // renting and investing instead, in nominal DKK: each year's net flow placed at the middle of the months owned
  const investReturn = res.inputs.eqReturn * (1 - INVEST_TAX), end = dayOf(h.sellDate);
  const grow = (day: number) => Math.pow(1 + investReturn, Math.max(0, end - day) / 365.25);
  let renter = fromToday ? (h.price - h.mortgageDebt - h.bankDebt) * grow(dayOf(res.inputs.startDate)) : y0.purchaseCash * grow(dayOf(h.buyDate));
  for (const r of Y.slice(first, last + 1)) {
    const y = r.homes[i];
    const from = Math.max(dayOf(`${r.year}-01-01`), fromToday ? dayOf(res.inputs.startDate) : dayOf(h.buyDate)), to = Math.min(dayOf(`${r.year + 1}-01-01`), end);
    const own = y.interest + y.bidrag + y.principal + y.evs + y.grund + (y.imputedTax ?? 0) + y.running + y.refi - y.rentIncome - y.interestRelief;
    const rentPaid = h.use === 'home' ? res.inputs.rent * r.priceIndex * y.months : 0;
    renter += (own - rentPaid) * grow((from + to) / 2);
  }
  const renterHas = dated(s, renter, h.sellDate), vsRenting = fromSale - renterHas;
  return {
    from: r0.year, to: s.year, months, fromToday, bought, sold, change, buyCosts, sellCosts, interest, taxes, imputedTax, saleTax, running, refi, rent, relief,
    result, putIn, gotBack,
    loanInflation: result - (change - buyCosts - sellCosts - saleTax - interest - taxes - imputedTax - running - refi + rent + relief),
    taxableGain: flow(s, ys.taxableGain), rentInstead, renterHas, vsRenting, investReturn,
  };
}
