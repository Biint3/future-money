// The tabbed panels: year-by-year table, model check and rules used.
import type { McSummary, RunResult, YearRow } from '../engine';
import { esc, fmtDate, type View } from './format';

const byId = (id: string) => document.getElementById(id) as HTMLElement;

/** `mc` adds the 10th and 90th percentile net worth columns (the fan chart's table view). */
export function renderTable(res: RunResult, v: View, mc: McSummary | null): void {
  const Y = res.years, I = res.inputs;
  const m = (r: YearRow, x: number) => v.money(v.basis(r, x)), fl = (r: YearRow, x: number) => v.money(v.flow(r, x));
  const cols: [string, (r: YearRow, i: number) => string | number][] = [
    ['Age', r => r.age], ['Year', r => (r.months < 12 - 1e-9 ? `${r.year}*` : r.year)], ['Income', r => fl(r, r.gross + r.penPay + r.statePen + r.rentalIncome)],
    ['Taxes', r => fl(r, r.incomeTax + r.shareTax + r.askTax + r.palTax + r.propTax)], ['Housing', r => fl(r, r.housing)], ['Living', r => fl(r, r.living)],
    ['Invested', r => fl(r, r.invested - r.withdrawn)], ['Cash', r => m(r, r.cash)], ['ASK', r => m(r, r.ask)], ['Free acct', r => m(r, r.depot)],
    ['Pension', r => m(r, r.pension)], ['Home', r => m(r, r.home)], ['Debt', r => m(r, r.debt)], ['Net worth', r => m(r, r.netWorth)],
  ];
  if (mc && mc.ages.length === Y.length) {
    const b = v.real ? mc.real : mc.nominal;
    cols.push(['Net worth P10', (_, i) => v.money(b.p10[i])], ['P50', (_, i) => v.money(b.p50[i])], ['P90', (_, i) => v.money(b.p90[i])]);
  }
  const part = Y[0] && Y[0].months < 12 - 1e-9 ? ` * ${Y[0].year} from today (${fmtDate(I.startDate)}).` : '';
  byId('panelT').innerHTML = `<p class="cap note">All figures in ${v.basisLabel}, ${v.cur === 'EUR' ? '€' : 'DKK'}. Flows are totals for the year; balances are at 31 December.${part} Invested is net of withdrawals. Net worth follows the median market path; P10 / P50 / P90 are percentiles of the simulated markets.</p><div class="scroll"><table><thead><tr>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${Y.map((r, i) => `<tr class="${r.age === I.retireAge ? 'ret' : ''}">${cols.map(c => `<td>${esc(c[1](r, i))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

const RULES: [string, string][] = [
  ['AM-bidrag', '8% of salary and of employer-scheme pension contributions'], ['Bundskat (bottom-bracket tax)', '12.01% above personfradrag 54,100 kr'],
  ['Mellemskat (middle bracket)', '7.5% above 641,200 kr'], ['Topskat', '7.5% above 777,900 kr'], ['Top-topskat', '5% above 2,592,700 kr'],
  ['Beskæftigelsesfradrag (employment deduction)', '12.75%, max 63,300 kr; jobfradrag 4.5% above 235,200 kr, max 3,100 kr'],
  ['Negative capital income', 'Deducted at the municipal rate, plus 8% extra on the first 50,000 kr'],
  ['Aktieindkomst (share income)', '27% up to 79,400 kr, 42% above'], ['ASK', '17% on yearly gains; cap 174,200 kr (2026), 257,300 kr (2027), 334,300 kr (2028), 514,600 kr from 2029 per the Nov 2026 agreement'],
  ['PAL-skat', '15.3% on yearly pension returns'], ['Ejendomsværdiskat (home value tax)', '5.1‰ of 80% of value up to 10,018,000 kr, 14‰ above'],
  ['Grundskyld', 'Your promille × land value × 80%'], ['Tinglysning (registration fees)', 'Deed 1,850 kr + 0.6%; mortgage 1,825 kr + 1.45%'],
  ['Selling your home or summer house', 'Gain tax-free (parcelhusreglen / sommerhusreglen) if you have used it yourself and the plot is under 1,400 m²'],
  ['Letting a home all year', 'Rent minus running costs and grundskyld is personal income with AM-bidrag; loan interest is negative capital income; no ejendomsværdiskat; a sale gain is capital income'],
];

/** Model check and rules: static per page load. */
export function renderStaticPanels(): void {
  byId('panelC').innerHTML = `<p>The engine was checked against the original spreadsheet (Money_check_v4, sheet <i>Future calculation</i>): a replica of the sheet's own logic reproduced its totals to within 0.001% at every checked age. Differences in this projection therefore come from the corrected rules below, not from arithmetic. The check runs as a test in <code>tests/replica.test.ts</code>.</p>
  <ul class="check">
   <li>Home purchase is now in the cash flow and in net worth (the old Asset block was disconnected).</li>
   <li>Starting balances are inputs, not hard-coded cells.</li>
   <li>Pension contributions are a share of each year's salary, paid before income tax with 8% AM-bidrag (labour market contribution), and returns pay 15.3% PAL-skat (pension return tax).</li>
   <li>Income tax uses the 2026 brackets instead of a flat 37%.</li>
   <li>Retirement is modelled: salary stops, spending changes, pensions pay out, investments are drawn down.</li>
   <li>Results can be shown in today's money.</li>
  </ul>`;
  byId('panelA').innerHTML = `<p>The plan runs from today to 31 December of the year you reach the last age, month by month. A month is split on the day of any event (a purchase, a sale, a birthday that starts retirement or a pension) and every amount is prorated by days. Prices, rents and salary move each 1 January; taxes are settled each 31 December, and the short first year is taxed as if its income had run all year, cut to the months covered.</p>
  <p>Denmark, 2026 amounts, indexed each year by the rate you set. Change any rate in the Tax group; other countries can be added as new tax modules.</p>
  <div class="scroll"><table><thead><tr><th>Rule</th><th>Value used</th></tr></thead><tbody>${RULES.map(r => `<tr><td>${r[0]}</td><td style="white-space:normal;text-align:left">${r[1]}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">Not yet modelled: aldersopsparing limits, senior employment deduction, the ASK cap agreement still needing legislation, freezes on property tax increases, the 10,000 kr yearly allowance and improvements in the taxable gain on a let home. State pension is an estimate you can edit.</p>`;
}
