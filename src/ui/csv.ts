// The yearly table as CSV, for a spreadsheet: every year, more columns than the table on screen.
// Semicolon-separated with whole numbers (no thousands separators), which Danish and other European
// spreadsheet settings open directly. Pure, unit-tested.
import type { RunResult, YearRow } from '../engine';
import type { View } from './format';
import { wrapperShort } from './schema';
import { countryMix } from './taxNames';

type Col = [string, (r: YearRow) => number | string];

const cell = (x: number | string) => {
  const s = typeof x === 'number' ? String(Math.round(x)) : x;
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function tableCsv(res: RunResult, v: View): string {
  const unit = `${v.cur === 'EUR' ? '€' : 'DKK'}${v.real ? ", today's money" : ''}`;
  const f = (name: string, g: (r: YearRow) => number): Col => [name, r => v.dispFlow(r, g(r))];
  const b = (name: string, g: (r: YearRow) => number): Col => [name, r => v.disp(r, g(r))];
  const cols: Col[] = [
    [`Year (amounts in ${unit})`, r => r.year], ['Age', r => r.age], ['Months in plan', r => (Number.isInteger(r.months) ? r.months : r.months.toFixed(2).replace('.', ','))],
    f('Gross salary and employer pension', r => r.gross), f('Pension contributions', r => r.pensionContrib),
    f('Pension payouts', r => r.penPay), f('of which tax-free', r => r.penPayFree), f('State pension', r => r.statePen), f("of which Spain's pension", r => r.statePenEs ?? 0), f('Child benefit', r => r.childBenefit), f('Rent received', r => r.rentalIncome),
    f('Income tax', r => r.incomeTax), f(`of which ${({ dk: 'AM-bidrag', abroad: 'social contributions', both: 'AM-bidrag or social contributions' })[countryMix(res.years)]}`, r => r.am), f('Share tax', r => r.shareTax), f(`${wrapperShort(res.inputs)} tax`, r => r.askTax),
    f('Pension return tax', r => r.palTax), f('Property taxes', r => r.propTax), f('Wealth tax', r => r.wealthTax ?? 0), f('Danish tax on pensions while abroad (in income tax)', r => r.dkSourceTax ?? 0),
    f('Housing', r => r.housing), f('Loan interest', r => r.interestPaid), f('Loan repayments', r => r.principalPaid), f('Rent paid', r => r.rentPaid),
    f('Living costs', r => r.living), f('of which children', r => r.childCost), ['Retirement spending level (% of plan)', r => Math.round(r.spendLevel * 100)], f('Invested', r => r.invested), f('Withdrawn', r => r.withdrawn),
    b('Cash', r => r.cash), b(wrapperShort(res.inputs), r => r.ask), b('Investment account', r => r.depot), b('Pension', r => r.pension), b('of which earned abroad', r => r.pensionAbroad ?? 0),
    b('Homes', r => r.home), b('Loans', r => r.debt), b('Things you own', r => r.things ?? 0), b('Net worth', r => r.netWorth),
  ];
  // flows are totals for the year, balances at 31 December, on the median market path
  return [cols.map(c => cell(c[0])).join(';'), ...res.years.map(r => cols.map(c => cell(c[1](r))).join(';'))].join('\r\n') + '\r\n';
}

/** "future-money-table-YYYY-MM-DD.csv" */
export const csvName = (today: string) => `future-money-table-${today}.csv`;
