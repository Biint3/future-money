// Chart 1: net worth stacked by account, with milestone markers.
import type { ECharts } from 'echarts';
import type { Milestones, RunResult, YearRow } from '../../engine';
import { axisFmt, type View } from '../format';
import { FONT, ageAxis, moneyAxis, palette, tipItems, tooltipBase, type Option } from './theme';

export const ACCOUNTS: [string, keyof YearRow][] = [['Cash', 'cash'], ['ASK', 'ask'], ['Free account', 'depot'], ['Pension', 'pension'], ['Home equity', 'equity']];

export function netWorthKeys(): string {
  return ACCOUNTS.map(([n], i) => `<span><i style="background:var(--s${i + 1})"></i>${n}</span>`).join('') + `<span><i style="background:var(--ink);height:3px"></i>Total</span>`;
}

/** Vertical lines for retirement and each home bought or sold in the plan, one line per age. */
export function eventLines(res: RunResult): { xAxis: string; label: { formatter: string } }[] {
  const I = res.inputs, at = new Map<number, string[]>();
  const add = (age: number, text: string) => { if (age >= I.startAge && age <= I.endAge) at.set(age, [...(at.get(age) ?? []), text]); };
  add(I.retireAge, 'Retire');
  I.homes.forEach((h, i) => {
    res.years.forEach(r => {
      const y = r.homes[i];
      if (y.sold) add(r.age, `Sell ${h.name}`);
      if (y.bought) add(r.age, `Buy ${h.name}`);
    });
  });
  return [...at].map(([age, t]) => ({ xAxis: String(age), label: { formatter: t.join(' · ') } }));
}

export function renderNetWorth(chart: ECharts, res: RunResult, ms: Milestones, v: View): void {
  const Y = res.years, I = res.inputs, C = palette();
  const val = (r: YearRow, k: keyof YearRow) => v.disp(r, r[k] as number);
  const total = Y.map(r => val(r, 'netWorth')); const maxT = Math.max(...total);
  const mk: { name: string; coord: [string, number] }[] = [];
  if (ms.fiAge) mk.push({ name: 'Financial independence', coord: [String(ms.fiAge), total[ms.fiAge - I.startAge]] });
  if (ms.millionEur) mk.push({ name: '1 M€', coord: [String(ms.millionEur), total[ms.millionEur - I.startAge]] });
  if (ms.debtFree) mk.push({ name: 'Debt-free', coord: [String(ms.debtFree), total[ms.debtFree - I.startAge]] });
  const vlines = eventLines(res);
  const narrow = chart.getDom().clientWidth < 520;
  const opt: Option = {
    animationDuration: 500, textStyle: { fontFamily: FONT },
    grid: { left: 56, right: narrow ? 16 : 96, top: 40, bottom: 36 },
    tooltip: {
      ...tooltipBase(C, v),
      formatter: (ps: unknown) => {
        const items = tipItems(ps), r = Y[items[0].dataIndex];
        return `<b>Age ${r.age} · ${r.year}</b><br>` + items.map(p => `${p.marker}${p.seriesName}: <b>${v.money(p.value * v.rate)}</b>`).join('<br>') + `<br>Debt: ${v.money(val(r, 'debt') * v.rate)}`;
      },
    },
    xAxis: ageAxis(C, Y.map(r => r.age), narrow, false),
    yAxis: moneyAxis(C, axisFmt),
    series: [
      ...ACCOUNTS.map(([n, k], i) => ({
        name: n, type: 'line' as const, stack: 'nw', symbol: 'none', lineStyle: { width: 1, color: C.bg }, areaStyle: { color: C.s[i], opacity: 0.92 }, itemStyle: { color: C.s[i] },
        emphasis: { focus: 'series' as const }, data: Y.map(r => Math.max(0, val(r, k))),
        endLabel: narrow ? undefined : { show: true, formatter: (p: { value: unknown; seriesName?: string }) => (Number(p.value) < maxT * 0.05 ? '' : p.seriesName ?? ''), color: C.ink, fontSize: 12 },
      })),
      {
        name: 'Total', type: 'line', symbol: 'none', lineStyle: { width: 2.5, color: C.ink }, itemStyle: { color: C.ink }, data: total,
        markPoint: { symbol: 'circle', symbolSize: 10, itemStyle: { color: C.route, borderColor: C.bg, borderWidth: 2 }, label: { position: 'left', distance: 8, color: C.ink, fontSize: 12, formatter: (p: { name: string }) => p.name }, data: mk },
        markLine: { symbol: 'none', silent: true, lineStyle: { color: C.mute, type: 'dashed' }, label: { color: C.mute, fontSize: 12, position: 'insideEndTop' }, data: vlines },
      },
    ],
  };
  chart.setOption(opt, true);
}
