// Zoom into chosen years: one range of calendar years shared by the timeline charts, set from the
// buttons and year boxes above the net worth chart, or by dragging the slider / ctrl+scrolling on it.
import type { Point } from '../engine';
import { dayOf, isoOf } from '../engine';
import type { Palette } from './charts/theme';

/** Inclusive calendar years shown; null = the whole plan. */
export interface ZoomRange { from: number; to: number }
const ZKEY = 'nw-proj-zoom';
export const Z: { r: ZoomRange | null } = { r: loadRange() };

/** The range is kept in this browser between visits. */
function loadRange(): ZoomRange | null {
  try {
    const r = JSON.parse(localStorage.getItem(ZKEY) || 'null');
    return r && Number.isInteger(r.from) && Number.isInteger(r.to) && r.to >= r.from ? { from: r.from, to: r.to } : null;
  } catch { return null; }
}
export function saveRange(): void {
  try { if (Z.r) localStorage.setItem(ZKEY, JSON.stringify(Z.r)); else localStorage.removeItem(ZKEY); } catch { /* blocked */ }
}

/** The calendar year a month-end point closes (a 1 January point is the previous year's end). */
export const pointYear = (p: Point, i: number) => +(i === 0 ? p.date : isoOf(dayOf(p.date) - 1)).slice(0, 4);

/** Category indices to show, for an axis whose categories belong to these years. null = all. */
export function zoomIndices(years: number[], monthly: boolean, r: ZoomRange | null = Z.r): { startValue: number; endValue: number } | null {
  if (!r || !years.length) return null;
  let s = years.findIndex(y => y >= r.from);
  let e = years.length - 1;
  while (e > 0 && years[e] > r.to) e--;
  if (s < 0 || e < s) return null;
  // a month-end axis starts at the previous year's last point (1 January) so the line begins there
  if (monthly && s > 0) s--;
  return { startValue: s, endValue: e };
}

/** Years a range of indices covers, from what the user did on a chart's zoom. */
export function rangeFromIndices(years: number[], s: number, e: number, monthly: boolean): ZoomRange | null {
  if (!years.length) return null;
  s = Math.max(0, Math.min(years.length - 1, Math.round(s))); e = Math.max(s, Math.min(years.length - 1, Math.round(e)));
  const from = monthly && s > 0 ? years[Math.min(s + 1, years.length - 1)] : years[s];
  const to = Math.max(from, years[e]);
  if (from <= years[0] && to >= years[years.length - 1]) return null;
  return { from, to };
}

/** Span of years in view, for choosing axis labels. */
export const zoomSpan = (years: number[]): number => {
  const r = Z.r;
  const lo = years[0] ?? 0, hi = years[years.length - 1] ?? 0;
  return r ? Math.min(hi, r.to) - Math.max(lo, r.from) + 1 : hi - lo + 1;
};

/** ECharts dataZoom for a category x axis: drag and ctrl+scroll inside the plot, and an optional slider. */
export function dataZoom(C: Palette, years: number[], monthly: boolean, slider: boolean, narrow: boolean): object[] {
  const idx = zoomIndices(years, monthly) ?? { startValue: 0, endValue: Math.max(0, years.length - 1) };
  const out: object[] = [];
  // on phones the plot keeps normal scrolling; the slider and the buttons still zoom
  if (!narrow) out.push({ type: 'inside', xAxisIndex: 0, ...idx, zoomOnMouseWheel: 'ctrl', moveOnMouseWheel: false, moveOnMouseMove: true, preventDefaultMouseMove: false, filterMode: 'filter' });
  if (slider) out.push({
    type: 'slider', xAxisIndex: 0, ...idx, height: 26, bottom: 4, brushSelect: false, showDetail: false, filterMode: 'filter',
    borderColor: C.rule, backgroundColor: 'transparent', fillerColor: 'rgba(128,128,128,0.18)',
    dataBackground: { lineStyle: { color: C.mute, width: 1 }, areaStyle: { color: C.rule, opacity: 0.4 } },
    selectedDataBackground: { lineStyle: { color: C.ink, width: 1 }, areaStyle: { color: C.mute, opacity: 0.3 } },
    handleStyle: { color: C.panel, borderColor: C.mute }, moveHandleStyle: { color: C.mute, opacity: 0.5 },
  });
  return out;
}

/** The buttons and year boxes. `first`/`last`: the plan's calendar years; `retireYear`: the year you retire. */
export function renderZoomBar(first: number, last: number, retireYear: number | null): void {
  const box = document.getElementById('zoombar');
  if (!box) return;
  const r = Z.r, opts = (sel: number) => Array.from({ length: last - first + 1 }, (_, k) => first + k).map(y => `<option value="${y}"${y === sel ? ' selected' : ''}>${y}</option>`).join('');
  const preset = (id: string, label: string, on: boolean) => `<button type="button" class="btn small" data-z="${id}" aria-pressed="${on}">${label}</button>`;
  const is = (f: number, t: number) => !!r && r.from === f && r.to === t;
  const ret = retireYear !== null && retireYear >= first && retireYear <= last;
  box.innerHTML = `<span class="zl">Show</span>
    ${preset('all', 'Whole plan', !r)}${preset('5', 'Next 5 years', is(first, Math.min(last, first + 4)))}${preset('10', 'Next 10 years', is(first, Math.min(last, first + 9)))}
    ${ret ? preset('ret', 'Around retirement', is(Math.max(first, retireYear! - 5), Math.min(last, retireYear! + 5))) : ''}
    <label>from <select id="zFrom">${opts(r ? r.from : first)}</select></label><label>to <select id="zTo">${opts(r ? r.to : last)}</select></label>`;
  box.title = `Applies to all three charts. You can also drag the slider under the chart${matchMedia('(pointer: coarse)').matches ? '' : ', or Ctrl + scroll on it'}.`;
}

/** "Showing 2030–2040" lines on the other charts, with a button back to the whole plan. */
export function renderZoomNotes(): void {
  const r = Z.r;
  document.querySelectorAll<HTMLElement>('[data-zn]').forEach(n => {
    n.hidden = !r;
    n.innerHTML = r ? `Showing ${r.from}${r.to !== r.from ? `–${r.to}` : ''}, as chosen above the net worth chart. <button type="button" class="btn small" data-z="all">Show the whole plan</button>` : '';
  });
}

/** A preset or the year boxes changed. Returns the new range (null = whole plan), or undefined if nothing applies. */
export function zoomControl(t: HTMLElement, first: number, last: number, retireYear: number | null): ZoomRange | null | undefined {
  const z = t.closest<HTMLElement>('[data-z]')?.dataset.z;
  // at least two years in view: one year draws as a flat band with two ticks
  const clamp = (f: number, to: number): ZoomRange | null => {
    f = Math.max(first, Math.min(last, f)); to = Math.max(f + 1, Math.min(last, to));
    if (to > last) { to = last; f = Math.max(first, last - 1); }
    return f <= first && to >= last ? null : { from: f, to };
  };
  if (z === 'all') return null;
  if (z === '5') return clamp(first, first + 4);
  if (z === '10') return clamp(first, first + 9);
  if (z === 'ret' && retireYear !== null) return clamp(retireYear - 5, retireYear + 5);
  if (t.id === 'zFrom' || t.id === 'zTo') {
    const f = +(document.getElementById('zFrom') as HTMLSelectElement).value, to = +(document.getElementById('zTo') as HTMLSelectElement).value;
    return t.id === 'zFrom' ? clamp(f, Math.max(f, to)) : clamp(Math.min(f, to), to);
  }
  return undefined;
}
