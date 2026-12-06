// How net worth gets from today to retirement: income in, taxes and costs out, growth on top.
// Pure, unit-tested; the chart is charts/waterfall.ts. In today's money each year's flows are divided by
// that year's price level and balances by the year-end deflator, so the remainder is growth above inflation.
import type { RunResult } from '../engine';

export interface Step { label: string; value: number; total?: boolean }

export function waterfall(res: RunResult, real: boolean, toAge: number): Step[] {
  const I = res.inputs, Y = res.years;
  const last = Y.findIndex(r => r.age >= toAge), end = last < 0 ? Y.length - 1 : last;
  const fl = (k: number, x: number) => (real ? x / Y[k].priceIndex : x);
  const bal = (k: number, x: number) => (real ? x / Y[k].deflator : x);
  // net worth today: the balances in the form, homes owned today at their value less their loans
  const owned = I.homes.filter(h => h.ownedNow);
  const start = I.cash + I.ask + I.depot + I.pension + owned.reduce((s, h) => s + h.price - h.mortgageDebt - h.bankDebt, 0);
  let income = 0, tax = 0, living = 0, housing = 0, invTax = 0, homeGrowth = 0;
  for (let k = 0; k <= end; k++) {
    const r = Y[k];
    // pension payouts move money out of the pension: not new money
    income += fl(k, r.gross + r.statePen + r.rentalIncome + r.childBenefit);
    tax += fl(k, r.incomeTax); living += fl(k, r.living);
    housing += fl(k, r.housing - r.principalPaid); // repayments only move cash into equity
    invTax += fl(k, r.shareTax + r.askTax + r.palTax + (r.wealthTax ?? 0));
    // home price growth while owned all year or since buying; a sale year goes to the remainder
    r.homes.forEach((h, i) => {
      if (!h.owned || h.sold) return;
      const before = h.bought ? (real ? h.purchasePrice / r.priceIndex : h.purchasePrice)
        : k > 0 && Y[k - 1].homes[i]?.owned ? bal(k - 1, Y[k - 1].homes[i].value) : I.homes[i].price;
      homeGrowth += bal(k, h.value) - before;
    });
  }
  const endNw = bal(end, Y[end].netWorth);
  const rest = endNw - (start + income - tax - living - housing - invTax + homeGrowth);
  return [
    { label: 'Net worth today', value: start, total: true },
    { label: 'Income (salary, employer pension, state pension, rent)', value: income },
    { label: 'Income tax', value: -tax },
    { label: 'Living costs', value: -living },
    { label: 'Housing costs (not repayments)', value: -housing },
    { label: 'Tax on investments, pension returns and wealth', value: -invTax },
    { label: real ? 'Home prices above inflation' : 'Home price growth', value: homeGrowth },
    { label: real ? 'Returns above inflation, less buying and selling costs' : 'Investment returns, less buying and selling costs', value: rest },
    { label: `Net worth at ${Y[end].age}`, value: endNw, total: true },
  ];
}
