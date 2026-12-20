// Colours and shared chart pieces, resolved from the page's CSS variables so light and dark themes both work.
import { Z } from '../zoom';
import type { EChartsOption } from 'echarts';
import type { View } from '../format';

export interface Palette { ink: string; mute: string; rule: string; bg: string; panel: string; route: string; s: string[]; u: string[]; dark: boolean }

/** Resolves a CSS colour expression (including light-dark()) to an rgb() string. */
export function resolve(v: string): string {
  const d = document.createElement('i');
  d.style.color = v; document.body.appendChild(d);
  const c = getComputedStyle(d).color; d.remove();
  return c;
}

export function palette(): Palette {
  return {
    ink: resolve('var(--ink)'), mute: resolve('var(--mute)'), rule: resolve('var(--rule)'), bg: resolve('var(--bg)'),
    panel: resolve('var(--panel)'), route: resolve('var(--route)'),
    // validated series order: cash → ASK → investment account → pension → home equity → things you own
    s: [1, 2, 3, 4, 5, 6].map(i => resolve(`var(--s${i})`)),
    // the income-use chart's own ramp, so account colours keep one meaning
    u: [1, 2, 3, 4, 5, 6].map(i => resolve(`var(--u${i})`)),
    dark: isDark(resolve('var(--bg)')),
  };
}

/** True when an rgb() colour is dark (relative luminance below 0.2). */
function isDark(rgb: string): boolean {
  const [r, g, b] = (rgb.match(/[\d.]+/g) ?? ['255', '255', '255']).map(Number).map(c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.2;
}

export const FONT = 'Overpass, system-ui, sans-serif';

/** The parts of an axis-trigger tooltip item the formatters read. */
export interface TipItem { dataIndex: number; marker: string; seriesName: string; value: number }
export const tipItems = (ps: unknown): TipItem[] => (Array.isArray(ps) ? ps : [ps]) as TipItem[];

export function tooltipBase(C: Palette, v: View) {
  return {
    trigger: 'axis' as const, backgroundColor: C.panel, borderColor: C.rule, confine: true,
    textStyle: { color: C.ink, fontFamily: 'Overpass' },
    valueFormatter: (x: unknown) => v.money(Number(x) * v.rate),
  };
}

export function ageAxis(C: Palette, ages: number[], narrow: boolean, boundaryGap: boolean, years?: number[], span = Infinity) {
  // zoomed in to a few years: label every year with its age and calendar year
  const close = !!years && span <= 15;
  return {
    type: 'category' as const, data: ages.map(String), boundaryGap,
    axisLine: { lineStyle: { color: C.rule } }, axisTick: { show: false },
    axisLabel: close
      ? { color: C.mute, interval: narrow && span > 7 ? 1 : 0, formatter: (a: string) => `${a}\n${years![ages.indexOf(Number(a))] ?? ''}`, lineHeight: 14 }
      // the same ticks as the net worth chart: every 5th age (10th on narrow screens)
      : { color: C.mute, interval: (_: number, v: string) => Number(v) % (narrow ? 10 : 5) === 0 },
  };
}

/**
 * A month-by-month axis (one category per point) labelled at whole ages: the first point at or after
 * every 5th birthday (10th on narrow screens) shows that age.
 */
/** The last year in view, for not labelling the closing point past it. */
const zoomTo = () => Z.r?.to ?? Infinity;

export function monthAgeAxis(C: Palette, ages: number[], narrow: boolean, years?: number[], span = Infinity) {
  const label = new Map<number, string>();
  if (years && span <= 12) {
    // zoomed in: each year's end (the 1 January point closing it; every 2nd on narrow screens when
    // 7+ years show) as "age / year", the age reached that year: the same ticks as the yearly charts
    const every = narrow && span > 6 ? 2 : 1, to = zoomTo();
    for (let i = 1; i < years.length; i++) {
      const y = years[i]; // point i closes years[i]
      if (i + 1 < years.length && years[i + 1] === y + 1 && y % every === 0 && y <= to) label.set(i, `${Math.ceil(ages[i] - 1e-9) - 1}\n${y}`);
    }
  } else {
    const step = narrow ? 10 : 5;
    let next = Math.ceil((ages[0] ?? 0) / step) * step;
    ages.forEach((a, i) => { if (a >= next - 1e-9 && i > 0) { label.set(i, String(next)); next += step; } });
  }
  return {
    type: 'category' as const, data: ages.map((_, i) => String(i)), boundaryGap: false,
    axisLine: { lineStyle: { color: C.rule } }, axisTick: { show: false },
    // the category value is the point's index; ECharts' own index argument is not that once zoomed
    axisLabel: { color: C.mute, lineHeight: 14, interval: (_: number, v: string) => label.has(Number(v)), formatter: (v: string) => label.get(Number(v)) ?? '' },
  };
}

export function moneyAxis(C: Palette, axisFmt: (v: number) => string | number) {
  return { type: 'value' as const, axisLabel: { color: C.mute, formatter: axisFmt }, splitLine: { lineStyle: { color: C.rule, opacity: 0.6 } } };
}

export type Option = EChartsOption;
