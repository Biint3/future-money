// Chart 1: net worth stacked by account, month by month from today, with milestone markers and
// lines on the exact dates of purchases, sales and retirement.
import type { ECharts } from 'echarts';
import { dayOf, isoOf, type Milestones, type Point, type RunResult } from '../../engine';
import { axisFmt, fmtDate, type View } from '../format';
import { dataZoom, pointYear, zoomSpan } from '../zoom';
import { FONT, monthAgeAxis, moneyAxis, palette, tipItems, tooltipBase, type Option } from './theme';

type Acc = (p: Point) => number;
/** The stacked accounts; the tax-advantaged one is named after the country's account (ASK, Roth IRA). */
export const accounts = (wrapper = 'ASK'): [string, Acc][] => [
  ['Cash', p => p.cash], [wrapper, p => p.ask], ['Free account', p => p.depot], ['Pension', p => p.pension], ['Home equity', p => p.home - p.debt],
];

export function netWorthKeys(wrapper = 'ASK'): string {
  return accounts(wrapper).map(([n], i) => `<span><i style="background:var(--s${i + 1})"></i>${n}</span>`).join('') + `<span><i style="background:var(--ink);height:3px"></i>Total</span>`;
}

/** Index of the first point on or after a date: the month end that first shows an event. */
const pointAt = (P: Point[], date: string) => { const i = P.findIndex(p => p.date >= date); return i < 0 ? P.length - 1 : i; };

/** Vertical lines for retirement and each home bought or sold, labelled with the date, one line per month. */
export function eventLines(res: RunResult): { xAxis: number; label: { formatter: string; distance?: number } }[] {
  const at = new Map<number, string[]>();
  for (const e of res.events) {
    const what = e.kind === 'retire' ? 'Retire' : e.kind === 'buy' ? `Buy ${e.name}` : e.kind === 'sell' ? `Sell ${e.name}` : e.kind === 'refi' ? `Refinance ${e.name}` : e.name;
    const t = `${what} ${fmtDate(e.date)}`;
    const i = pointAt(res.points, e.date);
    at.set(i, [...(at.get(i) ?? []), t]);
  }
  // labels sit above the plot, horizontally; events close together are stacked in rows
  const gap = Math.max(1, Math.round(res.points.length / 9));
  let lastI = -Infinity, row = 0;
  return [...at].sort((a, b) => a[0] - b[0]).map(([i, text]) => {
    row = i - lastI < gap ? row + 1 : 0; lastI = i;
    return { xAxis: i, label: { formatter: text.join(' · '), distance: 4 + (row % 3) * 15 } };
  });
}

/** "today", or the last day of the month a month-end point closes. */
const pointLabel = (p: Point, i: number) => (i === 0 ? `today, ${fmtDate(p.date)}` : fmtDate(isoOf(dayOf(p.date) - 1)));

export function renderNetWorth(chart: ECharts, res: RunResult, ms: Milestones, v: View, wrapper = 'ASK'): void {
  const P = res.points, C = palette();
  const total = P.map(p => v.disp(p, p.netWorth)); const maxT = Math.max(...total);
  // milestones are ages of a year's end: mark them on that 31 December
  const yearEnd = (age: number) => {
    const r = res.years.find(y => y.age === age);
    const i = r ? P.findIndex(p => p.date === `${r.year + 1}-01-01`) : -1;
    return i < 0 ? null : ([i, total[i]] as [number, number]);
  };
  const mk: { name: string; coord: [number, number] }[] = [];
  const mark = (name: string, age: number | null) => { const c = age === null ? null : yearEnd(age); if (c) mk.push({ name, coord: c }); };
  mark('Financial independence', ms.fiAge); mark('1 M€', ms.millionEur);
  { const c = ms.debtFree === null ? null : yearEnd(ms.debtFree); if (c && c[1] > 0) mk.push({ name: 'Debt-free', coord: c }); }
  const narrow = chart.getDom().clientWidth < 520;
  const years = P.map(pointYear), span = zoomSpan(years);
  const opt: Option = {
    animationDuration: 500, textStyle: { fontFamily: FONT },
    grid: { left: 56, right: narrow ? 16 : 96, top: 56, bottom: span <= 12 ? 70 : 56 },
    dataZoom: dataZoom(C, years, true, true, narrow),
    tooltip: {
      ...tooltipBase(C, v),
      formatter: (ps: unknown) => {
        const items = tipItems(ps), i = items[0].dataIndex, p = P[i];
        // total first, then the accounts from the top of the stack down, then debt
        const tot = items.find(it => it.seriesName === 'Total'), acc = items.filter(it => it.seriesName !== 'Total').reverse();
        return `<b>Age ${Math.floor(p.age + 1e-9)} · ${pointLabel(p, i)}</b><br>` + (tot ? `${tot.marker}Total: <b>${v.money(tot.value * v.rate)}</b><br>` : '')
          + acc.map(it => `${it.marker}${it.seriesName}: ${v.money(it.value * v.rate)}`).join('<br>') + `<br><span style="opacity:.7">Debt: ${v.money(v.disp(p, p.debt) * v.rate)}</span>`;
      },
    },
    xAxis: monthAgeAxis(C, P.map(p => p.age), narrow, years, span),
    yAxis: moneyAxis(C, axisFmt),
    series: [
      ...accounts(wrapper).map(([n, get], i) => ({
        name: n, type: 'line' as const, stack: 'nw', symbol: 'none', lineStyle: { width: 1, color: C.bg }, areaStyle: { color: C.s[i], opacity: 0.92 }, itemStyle: { color: C.s[i] },
        emphasis: { disabled: true }, data: P.map(p => Math.max(0, v.disp(p, get(p)))),
        endLabel: narrow ? undefined : { show: true, formatter: (q: { value: unknown; seriesName?: string }) => (Number(q.value) < maxT * 0.05 ? '' : q.seriesName ?? ''), color: C.ink, fontSize: 12 },
      })),
      {
        name: 'Total', type: 'line', symbol: 'none', lineStyle: { width: 2.5, color: C.ink }, itemStyle: { color: C.ink }, data: total,
        markPoint: { symbol: 'circle', symbolSize: 10, itemStyle: { color: C.route, borderColor: C.bg, borderWidth: 2 }, label: { position: 'top', distance: 8, color: C.ink, fontSize: 12, backgroundColor: C.panel, borderColor: C.rule, borderWidth: 1, borderRadius: 4, padding: [2, 5], formatter: (q: { name: string }) => q.name }, data: mk },
        markLine: { symbol: 'none', silent: true, lineStyle: { color: C.mute, type: 'dashed' }, label: { color: C.ink, fontSize: 12, position: 'end', rotate: 0 }, data: eventLines(res) },
      },
    ],
  };
  chart.setOption(opt, true);
}
