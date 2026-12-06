// Chart 1: net worth stacked by account, month by month from today, with milestone markers and
// lines on the exact dates of purchases, sales and retirement.
import type { ECharts } from 'echarts';
import { careerSegments, dayOf, isoOf, planEnd, type Milestones, type PlanEvent, type Point, type RunResult } from '../../engine';
import { axisFmt, esc, fmtDate, type View } from '../format';
import { Z, dataZoom, pointYear, zoomSpan } from '../zoom';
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
export const pointAt = (P: Point[], date: string) => { const i = P.findIndex(p => p.date >= date); return i < 0 ? P.length - 1 : i; };

/** ①, ②, … for numbering events on the chart (plain numbers past 20). */
export const circled = (n: number) => (n >= 1 && n <= 20 ? String.fromCharCode(0x2460 + n - 1) : `(${n})`);

/** What an event is called in the key under the chart. */
export const eventText = (e: PlanEvent) =>
  e.kind === 'retire' ? 'Retire' : e.kind === 'buy' ? `Buy ${e.name}` : e.kind === 'sell' ? `Sell ${e.name}` : e.kind === 'refi' ? `Refinance ${e.name}`
    : e.kind === 'move' ? `Move to ${e.name}` : e.kind === 'job' ? `${e.name} starts` : e.name;

/**
 * Dashed lines for retirement, purchases, sales, job changes and moves, numbered ①②… in date order
 * (events in the same month share a line), with a key line listing them under the legend.
 */
export function eventLines(res: RunResult): { lines: { xAxis: number; label: { formatter: string } }[]; key: string; groups: number[][] } {
  const at = new Map<number, number[]>();
  res.events.forEach((e, k) => {
    const i = pointAt(res.points, e.date);
    at.set(i, [...(at.get(i) ?? []), k]);
  });
  const sorted = [...at].sort((a, b) => a[0] - b[0]);
  let n = 0;
  const key: string[] = [], lines: { xAxis: number; label: { formatter: string } }[] = [], groups: number[][] = [];
  for (const [i, ks] of sorted) {
    const nums = ks.map(k => {
      const e = res.events[k]; n++;
      key.push(`<button type="button" class="evbtn" data-ev="${k}" aria-expanded="false" aria-controls="evInfo" aria-label="What ${esc(eventText(e))} on ${fmtDate(e.date)} does"><b>${circled(n)}</b> ${esc(eventText(e))} ${fmtDate(e.date)} <span aria-hidden="true">›</span></button>`);
      return circled(n);
    });
    // breaks are shaded bands: numbered in the key, no line of their own
    const shown = ks.filter(k => res.events[k].kind !== 'break');
    if (shown.length) { lines.push({ xAxis: i, label: { formatter: nums.filter((_, j) => res.events[ks[j]].kind !== 'break').join('') } }); groups.push(shown); }
  }
  return { lines, key: key.join(''), groups };
}

/** The events behind each dashed line of the last net worth chart drawn, for clicks on a line. */
export let lineEvents: number[][] = [];

/** Shaded bands for breaks without salary, from the first day to the return to work. */
function breakAreas(res: RunResult): [{ xAxis: number; name: string }, { xAxis: number }][] {
  const I = res.inputs, end = planEnd(I), start = dayOf(I.startDate);
  return careerSegments(I, end).filter(s => !s.paid && s.from > start && s.from < end && I.career[s.step])
    .map(s => [{ xAxis: pointAt(res.points, isoOf(s.from)), name: I.career[s.step].name }, { xAxis: pointAt(res.points, isoOf(Math.min(s.to, end - 1))) }]);
}

/** "today", or the last day of the month a month-end point closes. */
const pointLabel = (p: Point, i: number) => (i === 0 ? `today, ${fmtDate(p.date)}` : fmtDate(isoOf(dayOf(p.date) - 1)));

/** A saved plan drawn over the chart as a dashed total. */
export interface Compare { name: string; res: RunResult }

export function renderNetWorth(chart: ECharts, res: RunResult, ms: Milestones, v: View, wrapper = 'ASK', cmp: Compare | null = null): void {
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
  // markers close together get their labels stacked, so they don't cover each other
  mk.sort((x, y) => x.coord[0] - y.coord[0]);
  const near = Math.max(1, P.length * 0.12);
  let lastX = -Infinity, lift = 8;
  const mkData = mk.map(m => { lift = m.coord[0] - lastX < near ? lift + 24 : 8; lastX = m.coord[0]; return { ...m, label: m.coord[0] > P.length * 0.75 ? { position: 'left' as const, distance: 8 } : { distance: lift } }; });
  const narrow = chart.getDom().clientWidth < 520;
  // the compared plan's points by date (both start today, so the month ends match)
  const cmpName = cmp ? `Compared: ${cmp.name}` : '';
  const cmpAt = new Map((cmp?.res.points ?? []).map(q => [q.date, q]));
  const ev = eventLines(res);
  const key = document.getElementById('ev1');
  if (key) { key.innerHTML = ev.key ? `<span class="evhint">Events: click one to see what it does or move it by a month or a year. You can also drag a handle at the foot of the chart.</span>${ev.key}` : ''; key.hidden = !ev.key; }
  lineEvents = ev.groups;
  // on a phone, lift every other label of lines that sit close together so the numbers don't overlap
  if (narrow) {
    let prev = -Infinity, up = false;
    const near = Math.max(2, P.length * 0.05);
    for (const l of ev.lines) {
      up = l.xAxis - prev < near ? !up : false;
      if (up) (l.label as { distance?: number }).distance = 20;
      prev = l.xAxis;
    }
  }
  const years = P.map(pointYear), span = zoomSpan(years);
  const opt: Option = {
    animationDuration: 500, textStyle: { fontFamily: FONT },
    grid: { left: 56, right: narrow ? 16 : 96, top: 56, bottom: span <= 12 ? 78 : 62 },
    dataZoom: dataZoom(C, years, true, true, narrow),
    tooltip: {
      ...tooltipBase(C, v),
      formatter: (ps: unknown) => {
        const items = tipItems(ps), i = items[0].dataIndex, p = P[i];
        // total first, then the accounts from the top of the stack down, then debt
        const tot = items.find(it => it.seriesName === 'Total'), other = items.find(it => it.seriesName === cmpName);
        const acc = items.filter(it => it.seriesName !== 'Total' && it.seriesName !== cmpName).reverse();
        return `<b>Age ${Math.floor(p.age + 1e-9)}\u2002·\u2002${pointLabel(p, i)}</b><br>` + (tot ? `${tot.marker}Total: <b>${v.money(tot.value * v.rate)}</b><br>` : '') + (other && Number.isFinite(Number(other.value)) ? `${other.marker}${esc(cmp!.name)}: <b>${v.money(other.value * v.rate)}</b><br>` : '')
          + acc.map(it => `${it.marker}${it.seriesName}: ${v.money(it.value * v.rate)}`).join('<br>') + `<br><span style="opacity:.7">Debt: ${v.money(v.disp(p, p.debt) * v.rate)}</span>`;
      },
    },
    xAxis: monthAgeAxis(C, P.map(p => p.age), narrow, years, span),
    yAxis: moneyAxis(C, axisFmt),
    series: [
      ...accounts(wrapper).map(([n, get], i) => ({
        name: n, type: 'line' as const, stack: 'nw', symbol: 'none', lineStyle: { width: 1, color: C.bg }, areaStyle: { color: C.s[i], opacity: 0.92 }, itemStyle: { color: C.s[i] },
        emphasis: { disabled: true }, data: P.map(p => Math.max(0, v.disp(p, get(p)))),
        endLabel: narrow || Z.r ? undefined : { show: true, formatter: (q: { value: unknown; seriesName?: string; dataIndex?: number }) => (Number(q.value) < (total[q.dataIndex ?? total.length - 1] ?? maxT) * 0.06 ? '' : q.seriesName ?? ''), color: C.ink, fontSize: 12 },
        labelLayout: { moveOverlap: 'shiftY' as const },
      })),
      {
        name: 'Total', type: 'line', symbol: 'none', lineStyle: { width: 2.5, color: C.ink }, itemStyle: { color: C.ink }, data: total,
        markPoint: { symbol: 'circle', symbolSize: 10, itemStyle: { color: C.route, borderColor: C.bg, borderWidth: 2 }, label: { position: 'top', distance: 8, color: C.ink, fontSize: 12, backgroundColor: C.panel, borderColor: C.rule, borderWidth: 1, borderRadius: 4, padding: [2, 5], formatter: (q: { name: string }) => q.name }, data: mkData },
        markLine: { symbol: 'none', silent: false, emphasis: { lineStyle: { color: C.ink, width: 2 } }, lineStyle: { color: C.mute, type: 'dashed' }, label: { color: C.ink, fontSize: 14, position: 'end', rotate: 0, distance: 4 }, data: ev.lines },
        markArea: { silent: true, itemStyle: { color: C.mute, opacity: 0.12 }, label: { color: C.mute, fontSize: 12, position: 'insideTop', distance: 6 }, data: breakAreas(res) },
      },
      ...(cmp ? [{
        name: cmpName, type: 'line' as const, symbol: 'none', z: 5, lineStyle: { width: 2, color: C.ink, type: [6, 4] as number[] }, itemStyle: { color: C.ink },
        data: P.map(p => { const q = cmpAt.get(p.date); return q ? v.disp(q, q.netWorth) : '-'; }) as (number | string)[],
      }] : []),
    ],
  };
  chart.setOption(opt, true);
}
