// Chart 3: fan chart of total net worth across Monte Carlo runs (P10/P25/P50/P75/P90).
// Bands are stacked differences on top of an invisible P10 line; stackStrategy 'all' keeps
// them correct when net worth is negative.
import type { ECharts } from 'echarts';
import type { Inputs, McSummary } from '../../engine';
import { axisFmt, esc, fmtDecimal, type View } from '../format';
import { Z, dataZoom, zoomSpan } from '../zoom';
import { DASHES, dashSwatch, solidSwatch } from './dashes';
import { FONT, ageAxis, moneyAxis, palette, tipItems, tooltipBase, type Option } from './theme';

// band opacities over the background: light theme, dark theme
const OPACITY = { light: { outer: 0.22, inner: 0.5 }, dark: { outer: 0.38, inner: 0.62 } };

/** `on`: when other plans are compared, the name of the plan shown, whose bands and median these are. */
export function fanKeys(on = ''): string {
  const o = OPACITY[palette().dark ? 'dark' : 'light'];
  const sw = (x: number) => `<i style="background:var(--s1);opacity:${x}"></i>`;
  return `<span>${sw(o.outer)}Middle 80% of outcomes (10th–90th percentile)</span><span>${sw(o.inner)}Middle 50% (25th–75th)</span><span><i style="background:var(--s1);height:3px"></i>${on ? `Median, ${esc(on)} (you're on it)` : 'Median'}</span>`;
}

/** The caption's extra sentence when other plans' medians are drawn. */
export const fanCompareNote = 'Bands and the Retire line: the plan you\'re on. Patterned lines: the median of each compared plan in its own simulated markets.';

/** The summary from the last draw: a redraw with the same one (only the compared lines changed) is not animated. */
let lastMc: McSummary | null = null;

export function fanCaption(I: Inputs, runs: number): string {
  const homes = I.homes.length > 0;
  return `Total net worth in ${runs.toLocaleString('da-DK')} simulated markets. Stock and pension returns${homes ? ' and home prices' : ''} rise and fall each month `
    + `(volatility ${fmtDecimal(I.eqVol * 100, 1)}%, ${fmtDecimal(I.penVol * 100, 1)}%${homes ? ` and ${fmtDecimal(I.homeVol * 100, 1)}%` : ''} a year; `
    + `correlation with stocks ${fmtDecimal(I.retCorr, 2)}${homes ? ` and ${fmtDecimal(I.homeCorr, 2)}` : ''}). `
    + 'Salary, inflation and interest rates follow your inputs.';
}

/**
 * `others`: plans compared on the net worth chart whose markets are simulated: their medians are drawn
 * as lines in the same patterns (`k`: the plan's position in the comparison), read by age.
 */
export function renderFan(chart: ECharts, mc: McSummary, I: Inputs, v: View, others: { name: string; k: number; mc: McSummary }[] = []): void {
  const C = palette(), o = OPACITY[C.dark ? 'dark' : 'light'];
  const b = v.real ? mc.real : mc.nominal;
  const d = (a: number[]) => a.map(x => x / v.rate);
  const p10 = d(b.p10), p25 = d(b.p25), p50 = d(b.p50), p75 = d(b.p75), p90 = d(b.p90);
  const diff = (hi: number[], lo: number[]) => hi.map((x, i) => x - lo[i]);
  const narrow = chart.getDom().clientWidth < 520;
  const med = others.map(o => {
    const ob = v.real ? o.mc.real : o.mc.nominal, at = new Map(o.mc.ages.map((a, i) => [a, ob.p50[i] / v.rate]));
    return { ...o, data: mc.ages.map(a => at.get(a) ?? '-') as (number | string)[] };
  });
  const short = (t: string) => (t.length > 18 ? t.slice(0, 17) + '…' : t);
  // end labels: none on phones or when zoomed in (the key names the lines); all of them kept apart
  const labels = !narrow && !Z.r, lay = { moveOverlap: 'shiftY' as const };
  const label = (text: string) => (labels ? { show: true, formatter: () => text, color: C.mute, fontSize: 12, distance: 6 } : undefined);
  // a compared median ending next to the Median shares its label: "Median · Retire at 60"
  const lastNum = (a: (number | string)[]) => { for (let i = a.length - 1; i >= 0; i--) if (typeof a[i] === 'number') return a[i] as number; return null; };
  const span = Math.max(...p90) - Math.min(...p10) || 1, endMed = p50[p50.length - 1];
  const joined = new Set(med.filter(m => { const x = lastNum(m.data); return x !== null && Math.abs(x - endMed) < span * 0.025; }).map(m => m.name));
  const animate = mc !== lastMc;
  lastMc = mc;
  const band = (name: string, data: number[], opacity: number, end?: string) => ({
    name, type: 'line' as const, stack: 'fan', stackStrategy: 'all' as const, symbol: 'none', silent: true,
    lineStyle: { width: 0 }, areaStyle: { color: C.s[0], opacity }, itemStyle: { color: C.s[0] }, data, endLabel: end ? label(end) : undefined,
  });
  const vlines: { xAxis: string; label: { formatter: string } }[] = [{ xAxis: String(I.retireAge), label: { formatter: 'Retire' } }];
  const opt: Option = {
    animation: animate, animationDuration: 400, textStyle: { fontFamily: FONT },
    grid: { left: 56, right: narrow ? 16 : others.length ? 150 : 116, top: 24, bottom: zoomSpan(mc.years) <= 15 ? 50 : 36 },
    dataZoom: dataZoom(C, mc.years, false, false, narrow),
    tooltip: {
      ...tooltipBase(C, v),
      formatter: (ps: unknown) => {
        const i = tipItems(ps)[0].dataIndex;
        const row = (n: string, x: number) => `${n}: <b>${v.money(x * v.rate)}</b>`;
        // the compared medians right after this plan's, each with its pattern
        return `<b>Age ${mc.ages[i]} · end of ${mc.years[i]}</b><br>` + [
          row('90th percentile', p90[i]), row('75th', p75[i]), row(med.length ? `${solidSwatch(18)} Median` : 'Median', p50[i]),
          ...med.filter(m => typeof m.data[i] === 'number').map(m => row(`${dashSwatch(m.k, 18)} Median, ${esc(m.name)}`, m.data[i] as number)),
          row('25th', p25[i]), row('10th percentile', p10[i]),
        ].join('<br>');
      },
    },
    xAxis: ageAxis(C, mc.ages, narrow, false, mc.years, zoomSpan(mc.years)),
    yAxis: moneyAxis(C, axisFmt),
    series: [
      { ...band('P10', p10, 0, '10th percentile'), areaStyle: undefined, labelLayout: lay },
      band('P10–P25', diff(p25, p10), o.outer),
      band('P25–P75', diff(p75, p25), o.inner),
      { ...band('P75–P90', diff(p90, p75), o.outer, '90th percentile'), labelLayout: lay },
      {
        // above the compared lines, so the plan you're on is never hidden
        name: 'Median', type: 'line', symbol: 'none', z: 6, lineStyle: { width: 2.5, color: C.s[0] }, itemStyle: { color: C.s[0] }, data: p50,
        endLabel: labels ? { show: true, formatter: () => ['Median', ...[...joined].map(short)].join(' · '), color: C.ink, fontSize: 12, fontWeight: 600, distance: 6 } : undefined,
        labelLayout: lay,
        markLine: { symbol: 'none', silent: true, lineStyle: { color: C.mute, type: 'dashed' }, label: { color: C.mute, fontSize: 12, position: 'end' }, data: vlines },
      },
      ...med.flatMap(m => {
        const d = DASHES[m.k % DASHES.length], w = (d.round ? 2.8 : 2) + (narrow ? 0.6 : 0);
        return [
          // a halo in the background colour, so the pattern reads over the bands
          { name: `Halo: ${m.name}`, type: 'line' as const, symbol: 'none', z: 3, silent: true, emphasis: { disabled: true }, lineStyle: { width: w + 3.5, color: C.bg, opacity: 0.85 }, data: m.data },
          {
            name: `Median, ${m.name}`, type: 'line' as const, symbol: 'none', z: 4, silent: true,
            lineStyle: { width: w, color: C.ink, type: d.dash, cap: d.round ? 'round' as const : 'butt' as const }, itemStyle: { color: C.ink },
            endLabel: labels && !joined.has(m.name) ? { show: true, formatter: () => short(m.name), color: C.ink, fontSize: 12, fontWeight: 600, distance: 6 } : undefined,
            labelLayout: lay, data: m.data,
          },
        ];
      }),
    ],
  };
  chart.setOption(opt, true);
}
