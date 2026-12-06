// Chart 6: taxes by type per year, with a read-out of today's average and marginal rate.
import type { ECharts } from 'echarts';
import type { Inputs, RunResult, YearRow } from '../../engine';
import { axisFmt, esc, fmtDecimal, type View } from '../format';
import { taxToday } from '../taxview';
import { countryMix, countryShort, socialName, type CountryMix } from '../taxNames';
import { dataZoom, zoomSpan } from '../zoom';
import { FONT, ageAxis, moneyAxis, palette, tipItems, tooltipBase, type Option } from './theme';

type Kind = [string, (r: YearRow) => number];
const kinds = (m: CountryMix): Kind[] => [
  ['Income tax', r => r.incomeTax - r.am],
  [socialName(m), r => r.am],
  ['Property taxes', r => r.propTax],
  ['Tax on investments', r => r.shareTax + r.askTax],
  ['Tax on pension returns', r => r.palTax],
  ['Wealth tax', r => r.wealthTax ?? 0],
];
/** Series the plan has: wealth tax only where some year pays it (colours stay with their series). */
const shown = (Y: YearRow[], K: Kind[]) => K.map((k, i) => ({ k, i })).filter(({ k, i }) => i < 5 || Y.some(r => k[1](r) > 0.5));

/** The legend, named by the countries the plan lives in (a year in Spain has no AM-bidrag). */
export function taxKeys(res: RunResult): string {
  return shown(res.years, kinds(countryMix(res.years))).map(({ k: [n], i }) => `<span><i style="background:var(--u${i + 1})"></i>${esc(n)}</span>`).join('');
}

const pc = (x: number) => `${fmtDecimal(x * 100, 1)}%`;

/** How much Spain's límite conjunto took off a year's wealth tax (0 when it did not apply; rounding ignored). */
export const capCut = (r: YearRow): number => {
  const cut = (r.wealthTaxFull ?? r.wealthTax) - r.wealthTax;
  return cut > Math.max(1, 0.005 * (r.wealthTaxFull ?? 0)) ? cut : 0;
};

/**
 * A note under the chart when Spain's cap on income and wealth tax together lowers the wealth tax in some year:
 * the rule in one sentence and when it applies. Empty otherwise.
 */
export function wealthCapNote(Y: YearRow[]): string {
  const capped = Y.filter(r => capCut(r) > 0);
  if (!capped.length) return '';
  const first = capped[0].age, last = capped.at(-1)!.age, n = capped.length;
  const when = n === 1 ? `at ${first}` : n === last - first + 1 ? `from ${first} to ${last}` : `in ${n} years, from ${first}`;
  const floor = capped.some(r => r.wealthTax <= 0.2 * (r.wealthTaxFull ?? 0) + 1);
  return `Spain's wealth tax is capped ${when}: income tax and wealth tax together may take at most 60% of the year's taxable income, and gains on investments held over a year don't count as income.${floor ? ' In years with little such income it falls to a fifth of the full amount, the least that is always paid.' : ''} Hover a bar for the full amount.`;
}

/** "Today: 31,2% of your salary goes in income tax, and 40,4% of a raise. 126.000 kr more salary reaches mellemskat." */
export function taxLine(I: Inputs, v: View): string {
  if (I.salary <= 0) return '';
  const t = taxToday(I);
  const b = t.next[0];
  return `Today: <b>${pc(t.avg)}</b> of your salary goes in income tax${I.taxSystem === 'dk' ? ' and AM-bidrag' : ''}, and <b>${pc(t.marginal)}</b> of a raise (marginal rate, after your own pension contribution).${
    b ? ` ${esc(v.money(b.gapSalary))} more salary a year reaches ${esc(b.name)} (${esc(v.money(b.threshold))} of personal income after AM-bidrag).` : I.taxSystem === 'dk' ? ' Your salary is already in the top brackets.' : ''}`;
}

export function renderTaxes(chart: ECharts, res: RunResult, v: View): void {
  const Y = res.years, C = palette(), mix = countryMix(res.years), K = kinds(mix);
  const narrow = chart.getDom().clientWidth < 520;
  const years = Y.map(r => r.year), span = zoomSpan(years);
  const opt: Option = {
    animationDuration: 500, textStyle: { fontFamily: FONT },
    grid: { left: 56, right: 16, top: 16, bottom: span <= 15 ? 50 : 36 },
    dataZoom: dataZoom(C, years, false, false, narrow),
    tooltip: {
      ...tooltipBase(C, v), axisPointer: { type: 'shadow' },
      formatter: (ps: unknown) => {
        const items = tipItems(ps), r = Y[items[0].dataIndex];
        const tot = items.reduce((s, p) => s + p.value, 0);
        // the wealth tax: what Spain's cap took off, in the same basis as the bar
        const cut = capCut(r), full = cut ? v.dispFlow(r, r.wealthTaxFull ?? 0) * v.rate : 0;
        const line = (p: (typeof items)[number]) => `${p.marker}${p.seriesName}: <b>${v.money(p.value * v.rate)}</b>`
          + (p.seriesName === 'Wealth tax' && cut ? `<br><span style="display:inline-block;max-width:230px;white-space:normal;opacity:.75;padding-left:14px">cut from ${v.money(full)} by Spain's cap on income and wealth tax together</span>` : '');
        return `<b>Age ${r.age} · ${r.year}</b>${mix === 'both' ? ` · ${esc(countryShort(r.country))}'s rules` : ''}<br>` + items.filter(p => Math.abs(p.value) > 0.5).map(line).join('<br>') + `<br>Total: <b>${v.money(tot * v.rate)}</b>`;
      },
    },
    xAxis: ageAxis(C, Y.map(r => r.age), narrow, true, years, span),
    yAxis: moneyAxis(C, axisFmt),
    series: shown(Y, K).map(({ k: [n, fn], i }) => ({ name: n, type: 'bar' as const, stack: 't', barCategoryGap: '18%', itemStyle: { color: C.u[i], borderColor: C.bg, borderWidth: narrow && i < 5 ? 0 : 1 }, data: Y.map(r => v.dispFlow(r, fn(r))) })),
  };
  chart.setOption(opt, true);
}
