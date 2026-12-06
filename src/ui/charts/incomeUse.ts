// Chart 2: where each year's income goes (taxes, housing, living, left to save) against income before tax.
import type { ECharts } from 'echarts';
import { careerSegments, dayOf, isoOf, planEnd, type RunResult, type YearRow } from '../../engine';
import { axisFmt, type View } from '../format';
import { countryMix, incomeTaxName, type CountryMix } from '../taxNames';
import { dataZoom, zoomSpan } from '../zoom';
import { FONT, ageAxis, moneyAxis, palette, tipItems, tooltipBase, type Option } from './theme';

type Use = [string, ((r: YearRow) => number) | null];
const uses = (m: CountryMix): Use[] => [
  [incomeTaxName(m), r => r.incomeTax],
  ['Investment, property & wealth taxes', r => r.shareTax + r.askTax + r.palTax + r.propTax + (r.wealthTax ?? 0)],
  ['Housing', r => r.housing - r.principalPaid],
  ['Living costs', r => r.living],
  ['Left to save (below 0: drawn from savings)', null],
];

export function incomeUseKeys(res: RunResult): string {
  return uses(countryMix(res.years)).map(([n], i) => `<span><i style="background:var(--u${i + 1})"></i>${n}</span>`).join('') + `<span><i style="background:var(--ink);height:3px"></i>Income before tax</span>`;
}

/** Unpaid breaks as bands over the years they touch, named like the net worth chart's. */
function breakBands(res: RunResult): [{ xAxis: number; name: string }, { xAxis: number }][] {
  const I = res.inputs, end = planEnd(I), start = dayOf(I.startDate), years = res.years.map(r => r.year);
  return careerSegments(I, end).filter(s => !s.paid && s.from > start && s.from < end && I.career[s.step]).flatMap(s => {
    const a = years.indexOf(+isoOf(s.from).slice(0, 4)), b = years.indexOf(+isoOf(Math.min(s.to, end) - 1).slice(0, 4));
    return a < 0 || b < 0 ? [] : [[{ xAxis: a - 0.5, name: I.career[s.step].name }, { xAxis: b + 0.5 }] as [{ xAxis: number; name: string }, { xAxis: number }]];
  });
}

export function renderIncomeUse(chart: ECharts, res: RunResult, v: View): void {
  const Y = res.years, C = palette(), USES = uses(countryMix(Y));
  const ucol = C.u;
  const inc = Y.map(r => r.gross + r.penPay + r.statePen + r.rentalIncome);
  const spent = (r: YearRow) => USES.slice(0, 4).reduce((s, [, g]) => s + g!(r), 0);
  const data = USES.map(([, fn]) => Y.map((r, i) => v.dispFlow(r, fn ? fn(r) : inc[i] - spent(r))));
  const narrow = chart.getDom().clientWidth < 520;
  const years = Y.map(r => r.year), span = zoomSpan(years);
  const opt: Option = {
    animationDuration: 500, textStyle: { fontFamily: FONT },
    grid: { left: 56, right: 16, top: 16, bottom: span <= 15 ? 50 : 36 },
    dataZoom: dataZoom(C, years, false, false, narrow),
    tooltip: {
      ...tooltipBase(C, v), axisPointer: { type: 'shadow' }, confine: true,
      formatter: (ps: unknown) => {
        const items = tipItems(ps), r = Y[items[0].dataIndex];
        return `<b>Age ${r.age} · ${r.year}${r.months < 12 - 1e-9 ? ' (from today)' : ''}</b><br>` + items.map(p => `${p.marker}${p.seriesName}: <b>${v.money(p.value * v.rate)}</b>`).join('<br>');
      },
    },
    xAxis: ageAxis(C, Y.map(r => r.age), narrow, true, years, span),
    yAxis: moneyAxis(C, axisFmt),
    series: [
      ...USES.map(([n], i) => ({ name: n, type: 'bar' as const, stack: 'u', barCategoryGap: '18%', itemStyle: { color: ucol[i], borderColor: C.bg, borderWidth: narrow ? 0 : 1 }, data: data[i] })),
      { name: 'Income before tax', type: 'line', symbol: 'none', step: false, lineStyle: { width: 2, color: C.ink }, itemStyle: { color: C.ink }, data: Y.map((r, i) => v.dispFlow(r, inc[i])),
        markArea: { silent: true, itemStyle: { color: C.mute, opacity: 0.12 }, label: { color: C.mute, fontSize: 12, position: 'insideTop', distance: 4 }, data: breakBands(res) } },
    ],
  };
  chart.setOption(opt, true);
}
