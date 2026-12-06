// The tabbed panels: year-by-year table, model check and rules used.
import type { McSummary, RunResult, YearRow } from '../engine';
import { Z } from './zoom';
import { wrapperShort } from './schema';
import { esc, fmtDate, type View } from './format';

const byId = (id: string) => document.getElementById(id) as HTMLElement;

/** `mc` adds the 10th and 90th percentile net worth columns (the fan chart's table view). */
export function renderTable(res: RunResult, v: View, mc: McSummary | null): void {
  const Y = res.years, I = res.inputs;
  const m = (r: YearRow, x: number) => v.money(v.basis(r, x)), fl = (r: YearRow, x: number) => v.money(v.flow(r, x));
  const cols: [string, (r: YearRow, i: number) => string | number][] = [
    ['Age', r => r.age], ['Year', r => (r.months < 12 - 1e-9 ? `${r.year}*` : r.year)], ['Net worth', r => m(r, r.netWorth)], ['Income', r => fl(r, r.gross + r.penPay + r.statePen + r.rentalIncome + r.childBenefit)],
    ['Taxes', r => fl(r, r.incomeTax + r.shareTax + r.askTax + r.palTax + r.propTax + (r.wealthTax ?? 0))], ['Housing', r => fl(r, r.housing)], ['Living', r => fl(r, r.living)],
    ['Invested', r => fl(r, r.invested - r.withdrawn)], ['Cash', r => m(r, r.cash)], [wrapperShort(I), r => m(r, r.ask)], ['Free acct', r => m(r, r.depot)],
    ['Pension', r => m(r, r.pension)], ['Home', r => m(r, r.home)], ['Debt', r => m(r, r.debt)],
  ];
  if (mc && mc.ages.length === Y.length) {
    const b = v.real ? mc.real : mc.nominal;
    cols.push(['Net worth P10', (_, i) => v.money(b.p10[i])], ['P50', (_, i) => v.money(b.p50[i])], ['P90', (_, i) => v.money(b.p90[i])]);
  }
  const part = Y[0] && Y[0].months < 12 - 1e-9 ? ` * ${Y[0].year} from today (${fmtDate(I.startDate)}).` : '';
  const zoomed = Z.r ? `<p class="note">Showing ${Z.r.from}–${Z.r.to}, as zoomed on the charts. <button type="button" class="btn small" data-z="all">Show every year</button></p>` : '';
  byId('panelT').innerHTML = `<p class="cap note">All figures in ${v.basisLabel}, ${v.cur === 'EUR' ? '€' : 'DKK'}. Flows are totals for the year; balances are at 31 December.${part} Invested is net of withdrawals. Net worth follows the median market path; P10 / P50 / P90 are percentiles of the simulated markets. <button type="button" class="btn small" data-csv>Download every year as CSV</button> <span id="csvMsg" aria-live="polite"></span></p><div class="scroll"><table><thead><tr>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${Y.map((r, i) => (Z.r && (r.year < Z.r.from || r.year > Z.r.to) ? '' : `<tr class="${r.age === I.retireAge ? 'ret' : ''}">${cols.map(c => `<td>${esc(c[1](r, i))}</td>`).join('')}</tr>`)).join('')}</tbody></table></div>${zoomed}`;
}

const RULES: [string, string][] = [
  ['AM-bidrag', '8% of salary and of employer-scheme pension contributions'], ['Bundskat (bottom-bracket tax)', '12,01% above personfradrag 54.100 kr'],
  ['Mellemskat (middle bracket)', '7,5% above 641.200 kr'], ['Topskat', '7,5% above 777.900 kr'], ['Top-topskat', '5% above 2.592.700 kr'],
  ['Beskæftigelsesfradrag (employment deduction)', '12,75%, max 63.300 kr; jobfradrag 4,5% above 235.200 kr, max 3.100 kr'],
  ['Negative capital income', 'Deducted at the municipal rate, plus 8% extra on the first 50.000 kr'],
  ['Aktieindkomst (share income)', '27% up to 79.400 kr, 42% above'], ['ASK', '17% on yearly gains; cap 174.200 kr (2026), 257.300 kr (2027), 334.300 kr (2028), 514.600 kr from 2029, as agreed in November 2026: not law yet (bill expected February 2027); until it passes the cap stays 174.200 kr and the plan is too optimistic'],
  ['PAL-skat (pension return tax)', '15,3% on yearly pension returns; living abroad you can apply to be exempt (form 07.058), which the plan assumes unless you turn it off'],
  ['Folkepension (state pension)', 'In full with 9/10 of the years from 15 to pension age lived in Denmark, else in proportion (from July 2025); the 2026 grundbeløb (basic amount) is 7.544 kr a month. Paid abroad in the EU'],
  ['Danish pensions while living abroad (modelled for Spain)', 'Ratepension (instalment pension), livrente (life annuity) and folkepension: Denmark taxes them at source, with 25% in place of kommuneskat (municipal tax) and no kirkeskat (church tax). Aldersopsparing and § 53 A payouts: tax-free in Denmark'],
  ['§ 53 A pension', 'Contributions taxed as salary; the yearly return is capital income on your tax bill while you live in Denmark (losses carried forward), no PAL-skat; payouts tax-free in Denmark. Abroad, that country\'s rules apply: to the returns, and to the payouts as pension income. A partner\'s pension is always ordinary'], ['Ejendomsværdiskat (home value tax)', '5,1‰ of 80% of value up to 10.018.000 kr, 14‰ above'],
  ['Grundskyld (land tax)', 'Your promille × land value × 80%'], ['Tinglysning (registration fees)', 'Deed 1.850 kr + 0,6%; mortgage 1.825 kr + 1,45%'],
  ['Selling your home or summer house', 'Gain tax-free (parcelhusreglen / sommerhusreglen) if you have used it yourself and the plot is under 1.400 m²'],
  ['Letting a home all year', 'Rent minus running costs and grundskyld is personal income with AM-bidrag; loan interest is negative capital income; no ejendomsværdiskat; a sale gain is capital income'],
];

/** The other countries, in brief; full sources in docs/RATES.md. */
const OTHER_RULES: [string, [string, string][], string][] = [
  ['Spain (2026)', [
    ['Income tax (IRPF)', 'State + regional scale: Madrid 18–45%, Catalonia 19–50%, other regions 19–47%; mínimo personal 5.550 € (more from 65 and 75; Madrid\'s own is higher), 2.000 € flat expense, work-income reduction and the 2026 credit for low earners'],
    ['Social security', '6,5% of salary up to 61.214 € a year, and the solidarity contribution (0,19–0,24%) above'],
    ['Investments', 'Savings scale 19–30% on interest and on gains when sold, counted from what you paid (no step-up on arrival); no tax-advantaged account'],
    ['Pension while working there', 'By default no pension plan: what you and your employer pay into a pension today is paid as salary. Or a company pension plan (at most 10.000 € a year; returns untaxed, no wealth tax on it, payouts taxed as income). Or, still employed by a company at home, your pension at home keeps the contributions'],
    ['Indexation', 'Spain does not raise its tax brackets with inflation by law: they stay at 2026 amounts unless you set a yearly rise under Tax'],
    ['Danish pensions in Spain', 'Taxed as work income, with a credit for the Danish tax on them (no treaty since 2009). Aldersopsparing and § 53 A payouts: in full as income by default, or only their growth as an option (Spain\'s tax office hasn\'t ruled)'],
    ['Wealth tax', 'On worldwide net wealth on 31 December, pensions counted: Catalonia 0,21–3,48% above 500.000 €; Madrid none, but the solidarity tax still applies; other regions 0,2–3,5% above 700.000 €. Main home exempt to 300.000 €. The solidarity tax (1,7–3,5% above 3 M €, after 700.000 € exempt) tops it up. Income tax and wealth tax together are capped at 60% of income, but the cap can lower the wealth tax by at most 80%'],
    ['State pension', 'Work in Spain earns a contributory pension from 67 (65 with 38½ years of contributions): years lived in Denmark count towards the years needed and the percentage, and Spain pays its share, or its own pension on Spanish years if that is higher'],
    ['Pension plans', 'Contributions deductible up to 1.500 € (10.000 € with an employer plan); payouts are work income'],
    ['Homes', 'IBI ≈ 0,3% of value a year; transfer tax 6–10% + 1,5% fees; main-home gain assumed reinvested (tax-free)'],
  ], 'Not modelled: plusvalía municipal (add it to selling costs), regional credits, minimum pension top-ups, early retirement. Some Spanish figures could not be confirmed against the official texts.'],
  ['United States (2026, federal)', [
    ['Income tax', '10–37% after a 16.100 $ standard deduction, plus your flat state rate'],
    ['Payroll tax (FICA)', '6,2% to 184.500 $, Medicare 1,45% (+0,9% above 200.000 $)'],
    ['Investments', 'Roth IRA up to 7.500 $ a year, tax-free; brokerage gains 15% + state rate when sold; NIIT 3,8% above 200.000 $'],
    ['Pension', 'Own contributions as a traditional 401(k): no income tax going in, taxed when paid out; Social Security partly taxable'],
    ['Homes', 'Property tax at your rate; closing costs ≈ 3%; 250.000 $ of gain on a main home tax-free'],
  ], 'Not modelled: itemized deductions, the senior deduction, early-withdrawal penalties, RMDs, Roth income limits.'],
  ['Switzerland, Zürich (2026)', [
    ['Income tax', 'Federal 0–11,5% plus the Zürich tariff (0–13%) × Steuerfuss (2,14 in the city)'],
    ['Social contributions', 'AHV/IV/EO 5,3%, ALV 1,1% and accident insurance ≈ 1,2% (to 148.200 CHF)'],
    ['Investments', 'No tax on capital gains; no tax-advantaged account'],
    ['Pension', 'Contributions (BVG) deductible; payouts taxed as income'],
    ['Homes', 'Imputed rent taxed and mortgage interest deductible until 2028, neither from 2029; property gains tax 10–40%, −50% after 20 years; buying costs ≈ 0,2%'],
  ], 'Not modelled: wealth tax (≈ 0,1–0,6% of net wealth a year), dividends as income, pillar 3a, lump-sum pension tax. The Zürich tariffs are unconfirmed reconstructions.'],
];

/** Model check and rules: static per page load. */
export function renderStaticPanels(): void {
  byId('panelC').innerHTML = `<p>The engine was checked against the original spreadsheet (Money_check_v4, sheet <i>Future calculation</i>): a replica of the sheet's own logic reproduced its totals to within 0,001% at every checked age. Differences in this projection therefore come from the corrected rules below, not from arithmetic. The check runs as a test in <code>tests/replica.test.ts</code>.</p>
  <ul class="check">
   <li>Home purchase is now in the cash flow and in net worth (the old Asset block was disconnected).</li>
   <li>Starting balances are inputs, not hard-coded cells.</li>
   <li>Pension contributions are a share of each year's salary, paid before income tax with 8% AM-bidrag (labour market contribution), and returns pay 15,3% PAL-skat (pension return tax).</li>
   <li>A partner's salary, pension and state pension are taxed on their own, by the rules of the country you live in; capital income and rent count as yours. Married: the aktieindkomst threshold is shared (2 × 79.400 kr) and each of you can have an ASK.</li>
   <li>Børne- og ungeydelse (child benefit), tax-free, per child: 5.370 kr a quarter at 0–2, 4.248 kr at 3–6, 3.342 kr at 7–14 and 1.114 kr a month at 15–17; cut by 2% of income above 961.100 kr. Half if you share it with the other parent.</li>
   <li>Ratepension (instalment pension) is deductible up to 68.700 kr a year; contributions above that go to a livrente (life annuity), paid until the plan ends. Choose "For life" to pay the whole pension as a livrente. Aldersopsparing (age savings) takes up to 9.900 kr a year of your own contribution (64.200 kr in the last 7 years before folkepension): no deduction, and paid out tax-free over the payout period while you live in Denmark. Living abroad, that country taxes them; Denmark taxes a ratepension, livrente and folkepension at source, and Spain (no treaty since 2009) credits that tax. Other treaties are not modelled: check with a tax adviser.</li>
   <li>Income tax uses the 2026 brackets instead of a flat 37%.</li>
   <li>Retirement is modelled: salary stops, spending changes, pensions pay out, investments are drawn down.</li>
   <li>Results can be shown in today's money.</li>
  </ul>`;
  byId('panelA').innerHTML = `<p>The plan runs from today to 31 December of the year you reach the last age, month by month. A month is split on the day of any event (a purchase, a sale, a birthday that starts retirement or a pension) and every amount is prorated by days. Prices, rents and salary move each 1 January; taxes are settled each 31 December, and the short first year is taxed as if its income had run all year, cut to the months covered.</p>
  <h3>Denmark (2026)</h3><p>2026 amounts, indexed each year by the rate you set. Change any rate in the Tax group.</p>
  <div class="scroll"><table><thead><tr><th>Rule</th><th>Value used</th></tr></thead><tbody>${RULES.map(r => `<tr><td class="rk">${r[0]}</td><td style="white-space:normal;text-align:left">${r[1]}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">Not yet modelled: senior employment deduction, freezes on property tax increases, the 10.000 kr yearly allowance and improvements in the taxable gain on a let home. State pension is an estimate you can edit.</p>
  ${OTHER_RULES.map(([t, rows, note]) => `<h3>${t}</h3><div class="scroll"><table><tbody>${rows.map(r => `<tr><td class="rk">${r[0]}</td><td style="white-space:normal;text-align:left">${r[1]}</td></tr>`).join('')}</tbody></table></div><p class="note">${note}</p>`).join('')}
  <h3>Other country</h3><p class="note">One income tax rate (social contributions included), one rate on gains when sold, a property tax and buying costs, all set by you under Tax.</p>
  <p class="note">Moving: income is taxed where you live when you earn it; investments by where you live at the year's end; a tax-advantaged account is closed when you leave its country. Amounts in $ and CHF use the exchange rates under Tax.</p>`;
}
