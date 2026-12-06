// One year's money flows, for the Sankey: where the money came from and where it went. Pure, unit-tested.
// The cash side balances exactly: what came in minus what went out is the change in cash, and any
// remainder is cash interest. Pension contributions go straight to the pension, not through cash.
import type { YearRow } from '../engine';

export type Link = [from: string, to: string, value: number];

export const IN = 'Money in';
export const HOUSING = 'Housing';
export const PENSION = 'Pension savings';

/**
 * Flows of year `r` (DKK nominal); `prevCash` is cash at the start of the year. Links below 0,5 are
 * dropped. `taxName` names the income tax ("Income tax & AM-bidrag" in Denmark).
 */
export function yearFlows(r: YearRow, prevCash: number, taxName = 'Income tax'): Link[] {
  const emp = Math.max(0, r.gross - r.salary), own = Math.max(0, r.pensionContrib - emp);
  const inflow: [string, number][] = [
    ['Salary after own pension', r.salary - own], ['Pension payout', r.penPay], ['State pension', r.statePen], ['Child benefit', r.childBenefit],
    ['Rent received', r.rentalIncome], ['Home sale (after loans)', r.saleNet], ['Investments sold', r.withdrawn],
  ];
  const outflow: [string, number][] = [
    [taxName, r.incomeTax], ['Tax on investment gains', r.shareTax], ['Wealth tax', r.wealthTax ?? 0], [HOUSING, r.housing], ['Living costs', r.living],
    ['Invested', r.invested], ['Home purchase (deposit and costs)', r.purchaseCash],
  ];
  const sum = (xs: [string, number][]) => xs.reduce((s, [, x]) => s + x, 0);
  // change in cash = in − out + interest: the remainder of the identity is interest
  const dCash = r.cash - prevCash, interest = dCash - (sum(inflow) - sum(outflow));
  if (interest > 0.5) inflow.push(['Cash interest', interest]);
  else if (interest < -0.5) outflow.push(['Other costs', -interest]);
  if (dCash > 0) outflow.push(['Added to cash', dCash]); else inflow.push(['Taken from cash', -dCash]);

  const links: Link[] = [];
  const add = (a: string, b: string, x: number) => { if (x >= 0.5) links.push([a, b, x]); };
  for (const [n, x] of inflow) add(n, IN, x);
  // housing that is only rent goes straight to Rent (no one-to-one middle node)
  const rentOnly = r.rentPaid >= 0.5 && Math.abs(r.housing - r.rentPaid) < 0.5;
  for (const [n, x] of outflow) add(IN, rentOnly && n === HOUSING ? 'Rent' : n, x);
  if (rentOnly) { add('Own pension contribution', PENSION, own); add('Employer pension', PENSION, emp); return links; }
  // housing split by what it pays for
  const propTax = Math.min(r.propTax, r.housing), rent = r.rentPaid;
  const running = Math.max(0, r.housing - r.interestPaid - r.principalPaid - rent - propTax);
  add(HOUSING, 'Rent', rent); add(HOUSING, 'Loan interest & fees', r.interestPaid); add(HOUSING, 'Loan repayment', r.principalPaid);
  add(HOUSING, 'Property taxes', propTax); add(HOUSING, 'Running costs', running);
  // pension contributions, beside the cash flows
  add('Own pension contribution', PENSION, own); add('Employer pension', PENSION, emp);
  return links;
}
