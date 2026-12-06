// Chart 8: what moves the needle: change in net worth at retirement for each input nudged down and up.
import type { ECharts } from 'echarts';
import { axisFmt, esc, type View } from '../format';
import type { Nudge } from '../sensitivity';
import { FONT, palette, type Option } from './theme';

export const tornadoKeys = () => '<span><i style="background:var(--u3)"></i>Input lower (−1 point / −10%)</span><span><i style="background:var(--u4)"></i>Input higher (+1 point / +10%)</span>';

export function renderTornado(chart: ECharts, nudges: Nudge[], v: View): void {
  const C = palette(), N = [...nudges].reverse(); // largest at the top
  const narrow = chart.getDom().clientWidth < 520;
  // amounts are DKK in today's money; the axis shows them in the display currency
  const disp = (x: number) => x / v.rate;
  const opt: Option = {
    animationDuration: 300, textStyle: { fontFamily: FONT },
    grid: { left: narrow ? 110 : 150, right: 24, top: 8, bottom: 28 },
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: C.panel, borderColor: C.rule, confine: true, textStyle: { color: C.ink, fontFamily: 'Overpass' },
      formatter: (ps: unknown) => {
        const q = ps as { dataIndex: number }[], n = N[q[0].dataIndex];
        const s = (x: number) => `${x >= 0 ? '+' : '−'}${v.money(Math.abs(x))}`;
        return `<b>${esc(n.label)}</b><br>${esc(n.low)}: <b>${s(n.down)}</b><br>${esc(n.high)}: <b>${s(n.up)}</b>`;
      },
    },
    xAxis: { type: 'value', axisLabel: { color: C.mute, formatter: (x: number) => String(axisFmt(x)) }, splitLine: { lineStyle: { color: C.rule } } },
    yAxis: { type: 'category', data: N.map(n => n.label), axisTick: { show: false }, axisLine: { lineStyle: { color: C.ink } }, axisLabel: { color: C.ink, fontSize: narrow ? 12 : 13 } },
    series: [
      { name: 'Input lower', type: 'bar', barGap: '15%', barCategoryGap: '30%', itemStyle: { color: C.u[2], borderRadius: 3 }, data: N.map(n => disp(n.down)) },
      { name: 'Input higher', type: 'bar', itemStyle: { color: C.u[3], borderRadius: 3 }, data: N.map(n => disp(n.up)) },
    ],
  };
  chart.setOption(opt, true);
}
