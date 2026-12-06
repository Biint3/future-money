// Chart 5: one year's money flows (Sankey), year chosen with a slider.
import type { ECharts } from 'echarts';
import type { RunResult } from '../../engine';
import { esc, type View } from '../format';
import { HOUSING, IN, PENSION, yearFlows } from '../flows';
import { FONT, palette, type Option } from './theme';

/** The year shown; null = the first full year. Kept while the plan changes. */
export const SK: { year: number | null } = { year: null };

/** The slider's range and value for this plan. */
export function sankeyYears(res: RunResult): { first: number; last: number; year: number } {
  const Y = res.years, first = Y[0].year, last = Y[Y.length - 1].year;
  const dflt = Y.find(r => r.months >= 12 - 1e-9)?.year ?? first;
  return { first, last, year: Math.max(first, Math.min(last, SK.year ?? dflt)) };
}

export function renderSankey(chart: ECharts, res: RunResult, v: View): string {
  const Y = res.years, { year } = sankeyYears(res), k = Y.findIndex(r => r.year === year), r = Y[k];
  const prevCash = k > 0 ? Y[k - 1].cash : res.inputs.cash;
  const taxName = r.country === 'dk' ? 'Income tax & AM-bidrag' : 'Income tax';
  const links = yearFlows(r, prevCash, taxName), C = palette();
  // colour by role: taxes, housing, living, saving; the account colours for cash and pension
  const colour = (n: string): string => {
    if (n === IN) return C.ink;
    if (n === taxName || n === 'Tax on investment gains') return n === taxName ? C.u[0] : C.u[1];
    if (n === 'Wealth tax') return C.u[5];
    if (n === HOUSING || ['Rent', 'Loan interest & fees', 'Loan repayment', 'Property taxes', 'Running costs', 'Home purchase (deposit and costs)'].includes(n)) return C.u[2];
    if (n === 'Living costs' || n === 'Other costs') return C.u[3];
    if (n === 'Invested') return C.u[4];
    if (n === 'Added to cash' || n === 'Taken from cash' || n === 'Cash interest') return C.s[0];
    if (n === PENSION || n === 'Own pension contribution' || n === 'Employer pension' || n === 'Pension payout') return C.s[3];
    return C.mute;
  };
  const names = [...new Set(links.flatMap(l => [l[0], l[1]]))];
  const sinks = new Set(names.filter(n => !links.some(l => l[0] === n)));
  const narrow = chart.getDom().clientWidth < 560;
  const val = (x: number) => v.dispFlow(r, x);
  const opt: Option = {
    animationDuration: 300, textStyle: { fontFamily: FONT },
    tooltip: {
      trigger: 'item', backgroundColor: C.panel, borderColor: C.rule, confine: true, textStyle: { color: C.ink, fontFamily: 'Overpass' },
      formatter: (p: unknown) => {
        const q = p as { dataType: string; name: string; value: number; data: { source?: string; target?: string } };
        const amt = v.money(q.value * v.rate);
        return q.dataType === 'edge' ? `${esc(q.data.source!)} → ${esc(q.data.target!)}: <b>${amt}</b>` : `${esc(q.name)}: <b>${amt}</b>`;
      },
    },
    series: [{
      type: 'sankey', left: 8, right: narrow ? 8 : 230, top: 8, bottom: 8, nodeGap: 10, nodeWidth: 12, layoutIterations: 64,
      draggable: false, emphasis: { focus: 'adjacency' },
      // on phones the end nodes' labels sit to their left, on a background, so nothing runs off the edge
      data: names.map(n => ({ name: n, itemStyle: { color: colour(n), borderColor: C.bg, borderWidth: 1 },
        ...(narrow && sinks.has(n) ? { label: { position: 'left' as const } } : {}) })),
      links: links.map(([source, target, x]) => ({ source, target, value: val(x) })),
      lineStyle: { color: 'gradient', opacity: 0.3, curveness: 0.5 },
      label: {
        color: C.ink, fontSize: narrow ? 11 : 13,
        ...(narrow ? { backgroundColor: C.bg, padding: [1, 3], borderRadius: 3 } : {}),
        formatter: (p: unknown) => { const q = p as { name: string; value: number }; return narrow ? q.name : `${q.name}  ${v.money(q.value * v.rate)}`; },
      },
    }],
  } as Option;
  chart.setOption(opt, true);
  const ageAt = r.age;
  return `${year}${r.months < 12 - 1e-9 ? ' (from today)' : ''}, the year you turn ${ageAt}`;
}
