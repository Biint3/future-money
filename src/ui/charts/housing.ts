// Chart 7: what one home costs each year (interest, fees, property taxes, running costs, repayment),
// with a read-out of its loans and of the plan without it.
import type { ECharts } from 'echarts';
import type { Inputs, McSummary, RunResult, HomeYear } from '../../engine';
import { axisFmt, esc, fmtDecimal, fmtMoneyExact, type View } from '../format';
import { homeStory, withoutHome } from '../housing';
import { dataZoom, zoomSpan } from '../zoom';
import { FONT, ageAxis, moneyAxis, palette, tipItems, tooltipBase, type Option } from './theme';

type Part = [string, (h: HomeYear) => number];
const parts = (dk: boolean): Part[] => [
  ['Loan interest', h => h.interest],
  [dk ? 'Bidrag (mortgage margin)' : 'Loan fees', h => h.bidrag],
  ['Property taxes', h => h.evs + h.grund],
  ['Running costs', h => h.running],
  ['Repayment (builds equity)', h => h.principal],
];

/** The home shown; kept while the plan changes. */
export const HS: { i: number } = { i: 0 };

export function housingKeys(I: Inputs): string {
  const h = I.homes[HS.i];
  return parts(!h || h.country === 'dk' || (!h.country && I.taxSystem === 'dk')).map(([n], i) => `<span><i style="background:var(--u${i + 1})"></i>${esc(n)}</span>`).join('');
}

const pc = (x: number) => `${fmtDecimal(x * 100, 0)}%`;

/** The read-out above the chart: loans over time, totals, and the plan without this home. */
export function housingLine(I: Inputs, res: RunResult, v: View, mc: McSummary | null = null): string {
  const h = I.homes[HS.i];
  if (!h) return '';
  const s = homeStory(res, HS.i);
  if (!s.first) return `"${esc(h.name)}" is not owned within the plan.`;
  const loans = s.first.ltv > 0.005
    ? `Loans are ${pc(s.first.ltv)} of its value at the end of ${s.first.year}${s.ltv60 !== null ? `, 60% by age ${s.ltv60}` : ''}${s.paidOff !== null ? `, repaid by ${s.paidOff}` : ', not repaid within the plan'}.`
    : 'No loans on it.';
  const paid = `Over the years you own it: ${v.money(s.interest + s.bidrag)} in interest and fees, ${v.money(s.taxes)} in property taxes, ${v.money(s.running)} running costs (nominal).`;
  // a planned purchase against not buying it (a home you own today has no fair "without")
  let alt = '';
  if (!h.ownedNow) {
    const w = withoutHome(I, res, HS.i);
    const rowAt = (age: number) => res.years.find(r => r.age === age) ?? res.years[res.years.length - 1];
    const at = (d: number, age: number) => `${v.money(Math.abs(v.basis(rowAt(age), d)))} ${d >= 0 ? 'more' : 'less'}`;
    const instead = h.use === 'home' ? `renting instead at ${fmtMoneyExact(I.rent, v.cur, I.eurDkk)} a month (your rent input, today's money) and investing the difference` : 'not buying it';
    alt = `Buying it leaves you ${at(w.diffRetire, w.retireAge)} at ${w.retireAge} and ${at(w.diffEnd, I.endAge)} at ${I.endAge} than ${instead}${v.real ? ", in today's money" : ''}. The answer depends most on that rent.`;
  }
  // its value at retirement (or the last year owned) across the simulated markets
  let band = '';
  const hb = mc?.homes[HS.i];
  if (hb && mc.years.length === res.years.length) {
    let k = res.years.findIndex(r => r.age === I.retireAge);
    if (k < 0 || hb.p50[k] === null) { k = -1; hb.p50.forEach((x, j) => { if (x !== null) k = j; }); }
    if (k >= 0 && hb.p10[k] !== null) {
      const r = res.years[k], m = (x: number) => v.money(v.basis(r, x));
      band = `Its value at ${r.age}: ${m(hb.p50[k]!)} in the middle of the simulated markets, between ${m(hb.p10[k]!)} and ${m(hb.p90[k]!)} in 8 of 10${v.real ? " (today's money)" : ''}.`;
    }
  }
  return `${loans} ${band} ${paid} ${alt}`;
}

export function renderHousing(chart: ECharts, res: RunResult, v: View): void {
  const Y = res.years, C = palette(), I = res.inputs, h = I.homes[HS.i];
  const P = parts(!h || h.country === 'dk' || (!h.country && I.taxSystem === 'dk'));
  const narrow = chart.getDom().clientWidth < 520;
  const years = Y.map(r => r.year), span = zoomSpan(years);
  const opt: Option = {
    animationDuration: 500, textStyle: { fontFamily: FONT },
    grid: { left: 56, right: 16, top: 16, bottom: span <= 15 ? 50 : 36 },
    dataZoom: dataZoom(C, years, false, false, narrow),
    tooltip: {
      ...tooltipBase(C, v), axisPointer: { type: 'shadow' },
      formatter: (ps: unknown) => {
        const items = tipItems(ps), r = Y[items[0].dataIndex], hy = r.homes[HS.i];
        if (!hy?.owned) return `<b>Age ${r.age} · ${r.year}</b><br>Not owned`;
        const tot = items.reduce((s, p) => s + p.value, 0), debt = hy.mortgage + hy.bankLoan;
        return `<b>Age ${r.age} · ${r.year}</b><br>` + items.filter(p => Math.abs(p.value) > 0.5).map(p => `${p.marker}${p.seriesName}: <b>${v.money(p.value * v.rate)}</b>`).join('<br>')
          + `<br>Total: <b>${v.money(tot * v.rate)}</b><br>Value ${v.money(v.basis(r, hy.value))}, loans ${v.money(v.basis(r, debt))}${hy.value > 0 ? ` (${pc(debt / hy.value)})` : ''}`;
      },
    },
    xAxis: ageAxis(C, Y.map(r => r.age), narrow, true, years, span),
    yAxis: moneyAxis(C, axisFmt),
    series: P.map(([n, fn], i) => ({ name: n, type: 'bar' as const, stack: 'h', barCategoryGap: '18%', itemStyle: { color: C.u[i], borderColor: C.bg, borderWidth: narrow ? 0 : 1 }, data: Y.map(r => { const hy = r.homes[HS.i]; return hy?.owned ? v.dispFlow(r, fn(hy)) : 0; }) })),
  };
  chart.setOption(opt, true);
}
