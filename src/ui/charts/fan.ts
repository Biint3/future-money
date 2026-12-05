// Chart 3: fan chart of total net worth across Monte Carlo runs (P10/P25/P50/P75/P90).
// Bands are stacked differences on top of an invisible P10 line; stackStrategy 'all' keeps
// them correct when net worth is negative.
import type { ECharts } from 'echarts';
import type { Inputs, McSummary } from '../../engine';
import { axisFmt, fmtDecimal, type View } from '../format';
import { dataZoom, zoomSpan } from '../zoom';
import { FONT, ageAxis, moneyAxis, palette, tipItems, tooltipBase, type Option } from './theme';

// band opacities over the background: light theme, dark theme
const OPACITY = { light: { outer: 0.22, inner: 0.5 }, dark: { outer: 0.38, inner: 0.62 } };

export function fanKeys(): string {
  const o = OPACITY[palette().dark ? 'dark' : 'light'];
  const sw = (x: number) => `<i style="background:var(--s1);opacity:${x}"></i>`;
  return `<span>${sw(o.outer)}Middle 80% of outcomes (10th–90th percentile)</span><span>${sw(o.inner)}Middle 50% (25th–75th)</span><span><i style="background:var(--s1);height:3px"></i>Median</span>`;
}

export function fanCaption(I: Inputs, runs: number): string {
  const homes = I.homes.length > 0;
  return `Total net worth in ${runs.toLocaleString('da-DK')} simulated markets. Stock and pension returns${homes ? ' and home prices' : ''} rise and fall each month `
    + `(volatility ${fmtDecimal(I.eqVol * 100, 1)}%, ${fmtDecimal(I.penVol * 100, 1)}%${homes ? ` and ${fmtDecimal(I.homeVol * 100, 1)}%` : ''} a year; `
    + `correlation with stocks ${fmtDecimal(I.retCorr, 2)}${homes ? ` and ${fmtDecimal(I.homeCorr, 2)}` : ''}). `
    + 'Salary, inflation and interest rates follow your inputs.';
}

export function renderFan(chart: ECharts, mc: McSummary, I: Inputs, v: View): void {
  const C = palette(), o = OPACITY[C.dark ? 'dark' : 'light'];
  const b = v.real ? mc.real : mc.nominal;
  const d = (a: number[]) => a.map(x => x / v.rate);
  const p10 = d(b.p10), p25 = d(b.p25), p50 = d(b.p50), p75 = d(b.p75), p90 = d(b.p90);
  const diff = (hi: number[], lo: number[]) => hi.map((x, i) => x - lo[i]);
  const narrow = chart.getDom().clientWidth < 520;
  const label = (text: string) => (narrow ? undefined : { show: true, formatter: () => text, color: C.mute, fontSize: 12, distance: 6 });
  const band = (name: string, data: number[], opacity: number, end?: string) => ({
    name, type: 'line' as const, stack: 'fan', stackStrategy: 'all' as const, symbol: 'none', silent: true,
    lineStyle: { width: 0 }, areaStyle: { color: C.s[0], opacity }, itemStyle: { color: C.s[0] }, data, endLabel: end ? label(end) : undefined,
  });
  const vlines: { xAxis: string; label: { formatter: string } }[] = [{ xAxis: String(I.retireAge), label: { formatter: 'Retire' } }];
  const opt: Option = {
    animationDuration: 400, textStyle: { fontFamily: FONT },
    grid: { left: 56, right: narrow ? 16 : 116, top: 24, bottom: zoomSpan(mc.years) <= 15 ? 50 : 36 },
    dataZoom: dataZoom(C, mc.years, false, false, narrow),
    tooltip: {
      ...tooltipBase(C, v),
      formatter: (ps: unknown) => {
        const i = tipItems(ps)[0].dataIndex;
        const row = (n: string, x: number) => `${n}: <b>${v.money(x * v.rate)}</b>`;
        return `<b>Age ${mc.ages[i]} · end of ${mc.years[i]}</b><br>` + [
          row('90th percentile', p90[i]), row('75th', p75[i]), row('Median', p50[i]), row('25th', p25[i]), row('10th percentile', p10[i]),
        ].join('<br>');
      },
    },
    xAxis: ageAxis(C, mc.ages, narrow, false, mc.years, zoomSpan(mc.years)),
    yAxis: moneyAxis(C, axisFmt),
    series: [
      { ...band('P10', p10, 0, '10th percentile'), areaStyle: undefined },
      band('P10–P25', diff(p25, p10), o.outer),
      band('P25–P75', diff(p75, p25), o.inner),
      band('P75–P90', diff(p90, p75), o.outer, '90th percentile'),
      {
        name: 'Median', type: 'line', symbol: 'none', lineStyle: { width: 2.5, color: C.s[0] }, itemStyle: { color: C.s[0] }, data: p50,
        endLabel: narrow ? undefined : { show: true, formatter: () => 'Median', color: C.ink, fontSize: 12, fontWeight: 600, distance: 6 },
        markLine: { symbol: 'none', silent: true, lineStyle: { color: C.mute, type: 'dashed' }, label: { color: C.mute, fontSize: 12, position: 'end' }, data: vlines },
      },
    ],
  };
  chart.setOption(opt, true);
}
