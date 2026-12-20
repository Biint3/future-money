// Chart 1: net worth stacked by account, month by month from today, with milestone markers and
// lines on the exact dates of purchases, sales and retirement.
import { DASHES, dashSwatch, solidSwatch } from './dashes';
import type { ECharts } from 'echarts';
import { careerSegments, dayOf, isoOf, planEnd, residence, type Milestones, type PlanEvent, type Point, type RunResult } from '../../engine';
import { axisFmt, esc, fmtDate, goalName, type View } from '../format';
import { Z, dataZoom, pointYear, zoomSpan } from '../zoom';
import { countryShort } from '../taxNames';
import { FONT, monthAgeAxis, moneyAxis, palette, tipItems, tooltipBase, type Option } from './theme';

type Acc = (p: Point) => number;
/**
 * The stacked accounts; the tax-advantaged one is named after the country's account (ASK, Roth IRA). Things you own
 * come last, only in a plan that has some (`things`).
 */
export const accounts = (wrapper = 'ASK', things = true): [string, Acc][] => [
  ['Cash', p => p.cash], [wrapper, p => p.ask], ['Investment account', p => p.depot], ['Pension', p => p.pension], ['Home equity', p => p.home - p.debt],
  ...(things ? [['Things you own', (p: Point) => p.things ?? 0] as [string, Acc]] : []),
];

/** `total`: what the total line is called (the plan's name when other plans are compared). */
export function netWorthKeys(wrapper = 'ASK', total = 'Total', things = false): string {
  return accounts(wrapper, things).map(([n], i) => `<span><i style="background:var(--s${i + 1})"></i>${n}</span>`).join('') + `<span><i style="background:var(--ink);height:3px"></i>${esc(total)}</span>`;
}

/** Index of the first point on or after a date: the month end that first shows an event. */
export const pointAt = (P: Point[], date: string) => { const i = P.findIndex(p => p.date >= date); return i < 0 ? P.length - 1 : i; };

/** ①, ②, … for numbering events on the chart (plain numbers past 20). */
export const circled = (n: number) => (n >= 1 && n <= 20 ? String.fromCharCode(0x2460 + n - 1) : `(${n})`);

/** What an event is called in the key under the chart. */
export const eventText = (e: PlanEvent) =>
  e.kind === 'retire' ? 'Retire' : e.kind === 'buy' ? `Buy ${e.name}` : e.kind === 'sell' ? `Sell ${e.name}` : e.kind === 'refi' ? `Refinance ${e.name}`
    : e.kind === 'move' ? `Move to ${e.name}` : e.kind === 'job' ? `${e.name} starts`
    : e.kind === 'pjob' ? `Partner: ${e.name} starts` : e.kind === 'pbreak' ? `Partner's break: ${e.name}` : e.name;

/**
 * Thin grey lines for retirement, purchases, sales, job changes and moves, numbered ①②… in date order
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
      key.push(`<button type="button" class="evbtn" data-ev="${k}" aria-expanded="false" aria-controls="evInfo" aria-label="${circled(n)} ${esc(eventText(e))} ${fmtDate(e.date)}: what it does"><b>${circled(n)}</b> ${esc(eventText(e))} ${fmtDate(e.date)} <span aria-hidden="true">›</span></button>`);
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

/**
 * Where you live, for a plan in more than one country: a stretch per country from today or the move to the next
 * move or the end, each named (empty for a plan in one country).
 */
export function countryStretches(res: RunResult): { name: string; from: number; to: number }[] {
  const I = res.inputs, end = planEnd(I), R = residence(I, end), P = res.points;
  if (R.length < 2 || !P.length) return [];
  return R.map((r, k) => ({ name: countryShort(r.id), from: pointAt(P, isoOf(r.from)), to: k + 1 < R.length ? pointAt(P, isoOf(R[k + 1].from)) : P.length - 1 }))
    .filter(x => x.to > x.from);
}

/** "today", or the last day of the month a month-end point closes. */
const pointLabel = (p: Point, i: number) => (i === 0 ? `today, ${fmtDate(p.date)}` : fmtDate(isoOf(dayOf(p.date) - 1)));

/**
 * Another plan drawn over the chart as its total: a patterned ink line (`k`: its pattern in
 * charts/dashes.ts), or for `event`, the plan without an event, a thin solid grey line.
 */
export interface Compare { name: string; res: RunResult; k?: number; event?: boolean }

/** `cmp`: other plans drawn as lines; `name`: the plan shown, labelled at the end of its total when there are some. */
type Box = [number, number, number, number];
/**
 * Where each label goes, as a vertical shift: above its point (8 px up, 20 px tall), or one or two rows (24 px) higher,
 * whichever comes first without covering a label already placed, a point or a `taken` box (4 px apart) and stays
 * within `0..height`; null where none fits (the label is left out). `x`, `y`: the point in pixels; `w`: the label's
 * width; `right`: it ends at the point, else it is centred on it.
 */
export function placeLabels(items: { x: number; y: number; w: number; right: boolean }[], taken: Box[] = [], height = Infinity): (number | null)[] {
  const dots = items.map(it => [it.x - 5, it.x + 5, it.y - 5, it.y + 5] as Box), placed: Box[] = [...taken];
  return items.map((it, k) => {
    const a = it.right ? it.x - it.w : it.x - it.w / 2, b = it.right ? it.x : it.x + it.w / 2;
    const free = (dy: number) => {
      const top = it.y - 28 + dy, bottom = it.y - 8 + dy;
      return top >= 0 && bottom <= height && ![...placed, ...dots.filter((_, j) => j !== k)].some(([x0, x1, y0, y1]) => a < x1 + 4 && b > x0 - 4 && top < y1 + 4 && bottom > y0 - 4);
    };
    const dy = [0, -24, -48].find(free);
    if (dy === undefined) return null;
    placed.push([a, b, it.y - 28 + dy, it.y - 8 + dy]);
    return dy;
  });
}

export function renderNetWorth(chart: ECharts, res: RunResult, ms: Milestones, v: View, wrapper = 'ASK', cmp: Compare[] = [], name = ''): void {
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
  mark('Financial independence', ms.fiAge); mark(goalName(res.inputs, v), ms.millionEur);
  { const c = ms.debtFree === null ? null : yearEnd(ms.debtFree); if (c && c[1] > 0) mk.push({ name: 'Debt-free', coord: c }); }
  const narrow = chart.getDom().clientWidth < 520, gridRight = narrow ? 16 : cmp.length ? 170 : 128;
  // labels above their dots, those near the right end ending at the dot; once the axes are laid out (below), a label
  // that would cover another, a dot or an event's number, moves up, or is left out where none fits
  mk.sort((x, y) => x.coord[0] - y.coord[0]);
  const ends = mk.map(m => m.coord[0] > P.length * 0.75);
  const mkLabels = (dys: (number | null)[]) => mk.map((m, k) => ({ ...m, label: { show: dys[k] !== null, align: ends[k] ? 'right' as const : 'center' as const, offset: [ends[k] ? 6 : 0, dys[k] ?? 0] } }));
  const mkData = mkLabels(mk.map(() => 0));
  // the compared plan's points by date (both start today, so the month ends match)
  const cmpNames = cmp.map(c => `Compared: ${c.name}`);
  const swatchOf = (c: Compare, k: number) => (c.event ? solidSwatch(18, true) : dashSwatch(c.k ?? k, 18));
  const short = (t: string) => (t.length > 22 ? t.slice(0, 21) + '…' : t);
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
  const lands = countryStretches(res), landAt = (i: number) => lands.find(x => i >= x.from && i <= x.to)?.name;
  const opt: Option = {
    animationDuration: 500, textStyle: { fontFamily: FONT },
    grid: { left: 56, right: gridRight, top: 56, bottom: span <= 12 ? 78 : 62 },
    dataZoom: dataZoom(C, years, true, true, narrow),
    tooltip: {
      ...tooltipBase(C, v),
      formatter: (ps: unknown) => {
        const items = tipItems(ps), i = items[0].dataIndex, p = P[i];
        // total first, then the accounts from the top of the stack down, then debt
        const tot = items.find(it => it.seriesName === 'Total');
        const others = cmp.map((c, k) => [c, items.find(it => it.seriesName === cmpNames[k])] as const).filter(([, it]) => it && Number.isFinite(Number(it.value)));
        const acc = items.filter(it => it.seriesName !== 'Total' && !cmpNames.includes(it.seriesName ?? '') && !it.seriesName?.startsWith('Halo: ')).reverse();
        return `<b>Age ${Math.floor(p.age + 1e-9)}\u2002·\u2002${pointLabel(p, i)}${lands.length ? `\u2002·\u2002${esc(landAt(i) ?? '')}` : ''}</b><br>` + (tot ? `${cmp.length ? solidSwatch(18) + ' ' : tot.marker}${cmp.length && name ? esc(name) : 'Total'}: <b>${v.money(tot.value * v.rate)}</b><br>` : '')
          + others.map(([c, it]) => `${swatchOf(c, cmp.indexOf(c))} ${esc(c.name)}: <b>${v.money(it!.value * v.rate)}</b><br>`).join('')
          + acc.map(it => `${it.marker}${it.seriesName}: ${v.money(it.value * v.rate)}`).join('<br>') + `<br><span style="opacity:.7">Debt: ${v.money(v.disp(p, p.debt) * v.rate)}</span>`;
      },
    },
    xAxis: monthAgeAxis(C, P.map(p => p.age), narrow, years, span),
    yAxis: moneyAxis(C, axisFmt),
    series: [
      ...accounts(wrapper, P.some(p => p.things > 0)).map(([n, get], i) => ({
        name: n, type: 'line' as const, stack: 'nw', symbol: 'none', lineStyle: { width: 1, color: C.bg }, areaStyle: { color: C.s[i], opacity: 0.92 }, itemStyle: { color: C.s[i] },
        emphasis: { disabled: true }, data: P.map(p => Math.max(0, v.disp(p, get(p)))),
        endLabel: narrow || Z.r || cmp.length ? undefined : { show: true, formatter: (q: { value: unknown; seriesName?: string; dataIndex?: number }) => (Number(q.value) < (total[q.dataIndex ?? total.length - 1] ?? maxT) * 0.06 ? '' : q.seriesName ?? ''), color: C.ink, fontSize: 12 },
        labelLayout: { moveOverlap: 'shiftY' as const },
        // where you live: every other country's stretch faintly tinted, each named at its top left
        ...(i === 0 && lands.length ? {
          markArea: {
            silent: true,
            label: { position: 'insideTopLeft' as const, distance: 6, color: C.ink, fontSize: 12, fontWeight: 600 as const, backgroundColor: C.panel, borderColor: C.rule, borderWidth: 1, borderRadius: 4, padding: [2, 6] as [number, number] },
            data: lands.map((x, k) => [{ xAxis: x.from, name: x.name, itemStyle: { color: C.mute, opacity: k % 2 ? 0.08 : 0 } }, { xAxis: x.to }] as [{ xAxis: number; name: string; itemStyle: { color: string; opacity: number } }, { xAxis: number }]),
          },
        } : {}),
      })),
      {
        name: 'Total', type: 'line', symbol: 'none', lineStyle: { width: 2.5, color: C.ink }, itemStyle: { color: C.ink }, data: total,
        ...(cmp.length && name && !narrow && !Z.r ? { endLabel: { show: true, formatter: () => short(name), color: C.ink, fontSize: 13, fontWeight: 800 }, labelLayout: { moveOverlap: 'shiftY' as const } } : {}),
        markPoint: { symbol: 'circle', symbolSize: 10, itemStyle: { color: C.route, borderColor: C.bg, borderWidth: 2 }, label: { position: 'top', distance: 8, color: C.ink, fontSize: 12, backgroundColor: C.panel, borderColor: C.rule, borderWidth: 1, borderRadius: 4, padding: [2, 5], formatter: (q: { name: string }) => q.name }, data: mkData },
        markLine: { symbol: 'none', silent: false, emphasis: { lineStyle: { color: C.ink, width: 2 } }, lineStyle: { color: C.mute, type: 'solid', width: 1 }, label: { color: C.ink, fontSize: 14, position: 'end', rotate: 0, distance: 4 }, data: ev.lines },
        markArea: { silent: true, itemStyle: { color: C.mute, opacity: 0.12 }, label: { color: C.mute, fontSize: 12, position: 'insideTop', distance: 6 }, data: breakAreas(res) },
      },
      ...cmp.flatMap((c, k) => {
        // both plans start today, so their month ends match
        const at = new Map(c.res.points.map(q => [q.date, q])), d = DASHES[(c.k ?? k) % DASHES.length];
        const data = P.map(p => { const q = at.get(p.date); return q ? v.disp(q, q.netWorth) : '-'; }) as (number | string)[];
        const line = c.event
          ? { width: 2, color: C.mute, type: 'solid' as const }
          : { width: d.round ? 2.8 : 2, color: C.ink, type: d.dash, cap: d.round ? 'round' as const : 'butt' as const };
        return [
          // a halo in the background colour under the line, so the pattern reads over the coloured areas
          { name: `Halo: ${c.name}`, type: 'line' as const, symbol: 'none', z: 4, silent: true, tooltip: { show: false }, emphasis: { disabled: true }, lineStyle: { width: 5.5, color: C.bg, opacity: 0.85 }, data },
          {
            name: cmpNames[k], type: 'line' as const, symbol: 'none', z: 5, lineStyle: line, itemStyle: { color: line.color },
            endLabel: narrow || Z.r ? undefined : { show: true, formatter: () => short(c.name), color: c.event ? C.mute : C.ink, fontSize: 13, fontWeight: 600 },
            labelLayout: { moveOverlap: 'shiftY' as const },
            data,
          },
        ];
      }),
    ],
  };
  chart.setOption(opt, true);
  if (mk.length > 1) {
    const px = (c: number[]) => chart.convertToPixel({ xAxisIndex: 0, yAxisIndex: 0 }, c) as unknown as number[];
    // the event numbers over the plot: 16 px a number, 18 px tall, their distance above its top
    const gridTop = 56, events: Box[] = ev.lines.map(l => {
      const x = px([l.xAxis, 0])[0], w = 16 * [...l.label.formatter].length, d = (l.label as { distance?: number }).distance ?? 4;
      return [x - w / 2, x + w / 2, gridTop - d - 18, gridTop - d];
    });
    const dys = placeLabels(mk.map((m, k) => { const [x, y] = px(m.coord); return { x, y, w: m.name.length * 6.6 + 12, right: ends[k] }; }), events, chart.getHeight());
    const tot = (opt.series as { name?: string; markPoint?: { data: unknown } }[]).find(x => x.name === 'Total');
    // drawn again with them in place (a partial update leaves the labels where they were); a marker's own label takes
    // no distance, so the shift is an offset. A label with no room is left out: the KPIs above give every age
    if (dys.some(d => d !== 0) && tot?.markPoint) { tot.markPoint.data = mkLabels(dys); chart.setOption({ ...opt, animation: false }, true); }
  }

}
