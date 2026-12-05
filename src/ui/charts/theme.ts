// Colours and shared chart pieces, resolved from the page's CSS variables so light and dark themes both work.
import type { EChartsOption } from 'echarts';
import type { View } from '../format';

export interface Palette { ink: string; mute: string; rule: string; bg: string; panel: string; route: string; s: string[]; dark: boolean }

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
    // validated series order: cash → ASK → free account → pension → home equity
    s: [1, 2, 3, 4, 5].map(i => resolve(`var(--s${i})`)),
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
    trigger: 'axis' as const, backgroundColor: C.panel, borderColor: C.rule,
    textStyle: { color: C.ink, fontFamily: 'Overpass' },
    valueFormatter: (x: unknown) => v.money(Number(x) * v.rate),
  };
}

export function ageAxis(C: Palette, ages: number[], narrow: boolean, boundaryGap: boolean) {
  return {
    type: 'category' as const, data: ages.map(String), boundaryGap,
    axisLine: { lineStyle: { color: C.rule } }, axisLabel: { color: C.mute, interval: narrow ? 9 : 4 }, axisTick: { show: false },
  };
}

/**
 * A month-by-month axis (one category per point) labelled at whole ages: the first point at or after
 * every 5th birthday (10th on narrow screens) shows that age.
 */
export function monthAgeAxis(C: Palette, ages: number[], narrow: boolean) {
  const step = narrow ? 10 : 5, label = new Map<number, string>();
  let next = Math.ceil((ages[0] ?? 0) / step) * step;
  ages.forEach((a, i) => { if (a >= next - 1e-9 && i > 0) { label.set(i, String(next)); next += step; } });
  return {
    type: 'category' as const, data: ages.map((_, i) => String(i)), boundaryGap: false,
    axisLine: { lineStyle: { color: C.rule } }, axisTick: { show: false },
    axisLabel: { color: C.mute, interval: (i: number) => label.has(i), formatter: (_: string, i: number) => label.get(i) ?? '' },
  };
}

export function moneyAxis(C: Palette, axisFmt: (v: number) => string | number) {
  return { type: 'value' as const, axisLabel: { color: C.mute, formatter: axisFmt }, splitLine: { lineStyle: { color: C.rule, opacity: 0.6 } } };
}

export type Option = EChartsOption;
