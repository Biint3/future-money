// Chart 9: from today's net worth to net worth at retirement, step by step (horizontal waterfall).
import type { ECharts } from 'echarts';
import { axisFmt, esc, type View } from '../format';
import type { Step } from '../waterfall';
import { FONT, palette, type Option } from './theme';

export const waterfallKeys = () => '<span><i style="background:var(--ink)"></i>Net worth</span><span><i style="background:var(--u4)"></i>Adds</span><span><i style="background:var(--u3)"></i>Takes away</span>';

export function renderWaterfall(chart: ECharts, steps: Step[], v: View): void {
  const C = palette(), narrow = chart.getDom().clientWidth < 560;
  // a signed amount; one that rounds to nothing gets no sign
  const signed = (s: Step) => { const m = v.money(Math.abs(s.value)); return s.total || !/[1-9]/.test(m) ? m : `${s.value >= 0 ? '+' : '−'}${m}`; };
  const d = (x: number) => x / v.rate; // DKK to the display currency
  // each bar floats on the running total: an invisible base plus the visible step
  let run = 0;
  const base: number[] = [], bar: { value: number; itemStyle: { color: string } }[] = [];
  for (const s of steps) {
    if (s.total) { base.push(0); bar.push({ value: d(s.value), itemStyle: { color: C.ink } }); run = s.value; continue; }
    const from = run, to = run + s.value; run = to;
    base.push(d(Math.min(from, to))); bar.push({ value: d(Math.abs(s.value)), itemStyle: { color: s.value >= 0 ? C.u[3] : C.u[2] } });
  }
  const opt: Option = {
    animationDuration: 300, textStyle: { fontFamily: FONT },
    grid: { left: narrow ? 8 : 300, right: 70, top: 8, bottom: 28, containLabel: narrow },
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: C.panel, borderColor: C.rule, confine: true, textStyle: { color: C.ink, fontFamily: 'Overpass' },
      formatter: (ps: unknown) => {
        const s = steps[(ps as { dataIndex: number }[])[0].dataIndex];
        return `${esc(s.label)}: <b>${signed(s)}</b>`;
      },
    },
    xAxis: { type: 'value', splitNumber: narrow ? 3 : 6, axisLabel: { color: C.mute, hideOverlap: true, formatter: (x: number) => String(axisFmt(x)) }, splitLine: { lineStyle: { color: C.rule } } },
    yAxis: {
      type: 'category', inverse: true, data: steps.map(s => s.label), axisTick: { show: false }, axisLine: { lineStyle: { color: C.rule } },
      axisLabel: { color: C.ink, fontSize: narrow ? 11 : 13, width: narrow ? 150 : 290, overflow: 'break' as const },
    },
    series: [
      { type: 'bar', stack: 'w', silent: true, itemStyle: { color: 'transparent' }, data: base, tooltip: { show: false } },
      {
        type: 'bar', stack: 'w', barCategoryGap: '28%', data: bar, itemStyle: { borderRadius: 3 },
        label: { show: true, position: 'right', color: C.ink, fontSize: 12, formatter: (p: unknown) => { return signed(steps[(p as { dataIndex: number }).dataIndex]); } },
      },
    ],
  };
  chart.setOption(opt, true);
}
