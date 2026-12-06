// Handles under the event lines of the net worth chart: drag one to move the event (a purchase, a job
// change, retirement, a break's start or end, or the whole break). While dragging, a line and a label
// show where the event lands; on release the plan is re-run. A handle clicked without moving opens the
// event's panel. The handles are drawn straight on the chart's canvas (zrender), so redrawing the chart
// options never interrupts a drag. The event panel offers the same moves as buttons (keyboard, touch).
import { graphic, type ECharts } from 'echarts';
import { isoOf, type RunResult } from '../../engine';
import { edgeDay, moveEdges, type Edge } from '../eventMove';
import { circled, eventText, pointAt } from './netWorth';
import { FONT, palette } from './theme';

export interface DragHandlers {
  /** Where an event would land with `edge` dropped on `iso`: the days to mark and a sentence. */
  preview(k: number, edge: Edge, iso: string): { days: number[]; text: string } | null;
  /** Move event k so that `edge` lands on `iso`; false when it stays where it is. */
  commit(k: number, edge: Edge, iso: string): boolean;
  /** A handle clicked without moving: open event k. */
  open(k: number): void;
}

interface Grip { k: number; edge: Edge; idx: number; name: string }
interface Rect { x: number; y: number; width: number; height: number }
type El = InstanceType<typeof graphic.Group>;

/** Pill size, hit target and the step between stacked handles: larger for fingers. */
const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
let W = 12, H = 20, HIT_W = 32, HIT_H = 36, GAP = 38;

let cur: { chart: ECharts; res: RunResult; on: DragHandlers; layer: El | null; key: string; dragging: boolean; marks: Marks | null } | null = null;

/** The chart's milestone markers ("Financial independence", "1 M€") as rendered, before any lift. */
interface MarkItem { name: string; coord: [number, number]; label?: { position?: string; distance?: number } }
interface Marks { series: number; data: MarkItem[]; lifted?: boolean }
const marksOf = (chart: ECharts): Marks | null => {
  const S = ((chart.getOption() as { series?: { markPoint?: { data?: MarkItem[] } }[] }).series ?? []);
  const i = S.findIndex(x => (x.markPoint?.data?.length ?? 0) > 0);
  return i < 0 ? null : { series: i, data: S[i].markPoint!.data!.map(d => ({ ...d, label: { ...d.label } })) };
};

const plotRect = (chart: ECharts): Rect | null => {
  const m = (chart as unknown as { getModel(): { getComponent(t: string, i: number): { coordinateSystem?: { getRect(): Rect } } | undefined } }).getModel();
  return m.getComponent('grid', 0)?.coordinateSystem?.getRect() ?? null;
};
const xOf = (chart: ECharts, idx: number) => chart.convertToPixel({ xAxisIndex: 0 }, idx) as unknown as number;
const idxAt = (chart: ECharts, x: number, n: number) => Math.max(0, Math.min(n - 1, Math.round(chart.convertFromPixel({ xAxisIndex: 0 }, x) as unknown as number)));

/** The handles of a run: one per movable event (a break has three: start, whole, end). */
function gripsOf(res: RunResult): Grip[] {
  const P = res.points, out: Grip[] = [];
  res.events.forEach((e, k) => {
    for (const edge of moveEdges(res.inputs, e)) {
      const at = (ed: Edge) => pointAt(P, isoOf(edgeDay(res.inputs, e, ed)));
      const idx = edge === 'span' ? Math.round((at('from') + at('to')) / 2) : at(edge);
      const what = eventText(e);
      out.push({ k, edge, idx, name: edge === 'from' ? `Start of ${what}` : edge === 'to' ? `End of ${what}` : what });
    }
  });
  return out;
}

/** Draws the handles for a freshly rendered chart. */
export function setEventGrips(chart: ECharts, res: RunResult, on: DragHandlers): void {
  if (cur?.layer && cur.chart === chart) chart.getZr().remove(cur.layer);
  cur = { chart, res, on, layer: null, key: '', dragging: false, marks: marksOf(chart) };
  redrawGrips();
}

/** Puts the handles where the lines are now (after zooming or resizing). Cheap when nothing moved. */
export function redrawGrips(): void {
  if (!cur || cur.dragging) return;
  const { chart, res } = cur, rect = plotRect(chart), P = res.points;
  if (!rect || !P.length) return;
  const C = palette();
  [W, H, HIT_W, HIT_H, GAP] = coarse() ? [16, 26, 44, 48, 50] : [12, 20, 32, 36, 38];
  const all = gripsOf(res).map(g => ({ ...g, x: xOf(chart, g.idx) }));
  // a break too narrow for three handles gets only the one that moves it whole (zoom in for its start and end)
  const narrow = new Set(all.filter(g => g.edge === 'from').filter(g => {
    const to = all.find(t => t.k === g.k && t.edge === 'to');
    return !to || Math.abs(to.x - g.x) < 3 * HIT_W;
  }).map(g => g.k));
  const placed = all.filter(g => !(narrow.has(g.k) && (g.edge === 'from' || g.edge === 'to')))
    .filter(g => Number.isFinite(g.x) && g.x >= rect.x - 1 && g.x <= rect.x + rect.width + 1)
    .sort((a, b) => a.x - b.x);
  // handles closer than a handle's width stack upwards
  let lastX = -Infinity, slot = 0;
  const withSlot = placed.map(g => { slot = g.x - lastX < HIT_W - 6 ? slot + 1 : 0; lastX = g.x; return { ...g, slot }; });
  const key = JSON.stringify([withSlot.map(g => [g.k, g.edge, Math.round(g.x), g.slot]), rect, C.ink, C.panel]);
  if (key === cur.key) return;
  if (cur.layer) chart.getZr().remove(cur.layer);
  cur.key = key;
  const layer = new graphic.Group({ z: 100 } as object);
  for (const g of withSlot) layer.add(grip(g, g.x, rect.y + rect.height - H / 2 - 6 - g.slot * GAP, rect, g.slot > 0));
  onTop(layer, 100);
  chart.getZr().add(layer);
  cur.layer = layer;
  // a milestone's label that would sit on a handle (or its number) is lifted above the handles
  const boxes = withSlot.map(g => ({ x: g.x - HIT_W / 2, y: rect.y + rect.height - H - 6 - g.slot * GAP - 18, width: HIT_W, height: 0 }))
    .map(b => ({ ...b, height: rect.y + rect.height - b.y }));
  clearMarks(chart, rect, boxes);
}

function clearMarks(chart: ECharts, rect: Rect, boxes: Rect[]): void {
  const m = cur?.marks;
  if (!m) return;
  const hit = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  let moved = false;
  const placed: Rect[] = [];
  const data = m.data.map(d => {
    const [px, py] = chart.convertToPixel({ gridIndex: 0 }, d.coord) as unknown as [number, number];
    const t = new graphic.Text({ style: { text: d.name, font: `12px ${FONT}` } } as object);
    const w = t.getBoundingRect().width + 12, h = 20;
    if (!Number.isFinite(px) || d.label?.position === 'left') return d;
    let dist = d.label?.distance ?? 8;
    const box = () => ({ x: px - w / 2, y: py - 5 - dist - h, width: w, height: h });
    // above any handle it would cover, then above any label already lifted there
    for (let n = 0; n < 6; n++) {
      const over = [...boxes, ...placed].filter(b => hit(box(), b));
      if (!over.length) break;
      dist = py - 5 - Math.min(...over.map(b => b.y)) + 4;
    }
    dist = Math.min(dist, Math.max(8, py - 5 - h - rect.y));
    placed.push(box());
    if (dist === (d.label?.distance ?? 8)) return d;
    moved = true;
    return { ...d, label: { ...d.label, distance: dist } };
  });
  if (!moved && !m.lifted) return;
  m.lifted = moved;
  chart.setOption({ series: Array.from({ length: m.series + 1 }, (_, i) => (i === m.series ? { markPoint: { data } } : {})) });
}

function grip(g: Grip, x: number, y: number, rect: Rect, stacked: boolean): El {
  const C = palette(), span = g.edge === 'span', w = span ? W + 8 : W, cursor = span ? 'move' : 'ew-resize';
  const el = new graphic.Group({ x, y, draggable: true, cursor, z: 100 } as object);
  // a stacked handle has a thin leader down to the foot of its line
  if (stacked) el.add(new graphic.Line({ shape: { x1: 0, y1: H / 2, x2: 0, y2: rect.y + rect.height - y }, style: { stroke: C.ink, lineWidth: 1 }, silent: true } as object));
  // a larger, invisible target than the pill, for fingers; it covers the number above the pill too
  el.add(new graphic.Rect({ shape: { x: -HIT_W / 2, y: H / 2 - HIT_H, width: HIT_W, height: HIT_H }, style: { fill: 'rgba(0,0,0,0)' }, cursor } as object));
  el.add(new graphic.Rect({ shape: { x: -w / 2, y: -H / 2, width: w, height: H, r: 4 }, style: { fill: C.panel, stroke: C.ink, lineWidth: 1.5 }, silent: true } as object));
  const bars = span ? [-4, 0, 4] : [-2, 2], bh = H / 4;
  for (const dx of bars) el.add(new graphic.Line({ shape: { x1: dx, y1: -bh, x2: dx, y2: bh }, style: { stroke: C.ink, lineWidth: 1.25 }, silent: true } as object));
  // the event's number, as on the lines and in the key
  el.add(new graphic.Text({ style: { text: circled(g.k + 1), fill: C.ink, font: `600 12px ${FONT}`, align: 'center', verticalAlign: 'bottom' }, x: 0, y: -H / 2 - 1, silent: true } as object));
  const tip = label(`${g.name}: drag to move`, 0, -H / 2 - 16, rect, x);
  tip.traverse(c => { (c as unknown as { z: number }).z = 102; });
  tip.hide();
  el.add(tip);
  // the chart's own tooltip would cover the hint: it is off while the pointer is on a handle
  el.on('mouseover', () => { if (cur?.dragging) return; tip.show(); tipOn(false); });
  el.on('mouseout', () => { tip.hide(); if (!cur?.dragging) tipOn(true); });

  let guide: El | null = null, target = '', cancelled = false, p0: [number, number] = [0, 0], p1: [number, number] = [0, 0];
  const startX = x, startY = y, n = cur!.res.points.length;
  const at = (e: unknown): [number, number] => { const o = e as { offsetX?: number; offsetY?: number }; return [o.offsetX ?? 0, o.offsetY ?? 0]; };
  // the chart's tooltip is switched off while dragging: the guide's label says where the event lands
  const tipOn = (show: boolean) => { if (!cur) return; cur.chart.setOption({ tooltip: { show } }); if (!show) cur.chart.dispatchAction({ type: 'hideTip' }); };
  const clearGuide = () => { if (guide && cur) cur.chart.getZr().remove(guide); guide = null; };
  // Escape puts the handle back and moves nothing
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !cur?.dragging) return;
    cancelled = true; clearGuide(); el.x = startX; el.y = startY; cur.dragging = false; tipOn(true);
    document.removeEventListener('keydown', onKey);
  };
  el.on('dragstart', e => {
    if (!cur) return;
    cur.dragging = true; cancelled = false; tip.hide(); target = ''; p0 = p1 = at(e); tipOn(false);
    document.addEventListener('keydown', onKey);
  });
  el.on('drag', e => {
    if (!cur || cancelled) { el.x = startX; el.y = startY; return; }
    p1 = at(e);
    el.y = startY; // horizontal only
    el.x = Math.max(rect.x, Math.min(rect.x + rect.width, el.x));
    const iso = cur.res.points[idxAt(cur.chart, el.x, n)].date;
    if (iso === target) return;
    target = iso;
    clearGuide();
    const p = cur.on.preview(g.k, g.edge, iso);
    guide = p ? onTop(guideOf(cur.chart, cur.res, p.days, p.text, rect), 99) : null;
    if (guide) cur.chart.getZr().add(guide);
    cur.chart.dispatchAction({ type: 'hideTip' });
  });
  el.on('dragend', () => {
    document.removeEventListener('keydown', onKey);
    if (!cur || cancelled) return;
    const c = cur;
    clearGuide();
    c.dragging = false;
    tipOn(true);
    el.x = startX; el.y = startY;
    // a press that barely moved is a click: open the event. A swipe that moves nothing does nothing.
    const still = Math.abs(p1[0] - p0[0]) < 4 && Math.abs(p1[1] - p0[1]) < 4;
    if (target && Math.abs(p1[0] - p0[0]) >= 4 && c.on.commit(g.k, g.edge, target)) return;
    if (still) c.on.open(g.k);
  });
  return el;
}

/** zrender orders shapes by their own z, not their group's: lift every shape above the series. */
function onTop(g: El, z: number): El {
  g.traverse(c => { const d = c as unknown as { z: number }; if (!(d.z > z)) d.z = z; });
  return g;
}

/** Dashed lines where the event lands, and a label saying where. */
function guideOf(chart: ECharts, res: RunResult, days: number[], text: string, rect: Rect): El {
  const C = palette(), g = new graphic.Group({ z: 99, silent: true } as object);
  const xs = days.map(d => xOf(chart, pointAt(res.points, isoOf(d)))).filter(Number.isFinite);
  for (const x of xs) g.add(new graphic.Line({ shape: { x1: x, y1: rect.y, x2: x, y2: rect.y + rect.height }, style: { stroke: C.ink, lineWidth: 2, lineDash: [6, 4] }, silent: true } as object));
  if (xs.length === 2) g.add(new graphic.Rect({ shape: { x: Math.min(...xs), y: rect.y, width: Math.abs(xs[1] - xs[0]), height: rect.height }, style: { fill: C.ink, opacity: 0.14 }, silent: true } as object));
  g.add(label(text, xs[0] ?? rect.x, rect.y + 4, rect, 0, true));
  return g;
}

/** A label in the panel colours, kept inside the plot. `ox` is the parent's x (labels inside a handle). */
function label(text: string, x: number, y: number, rect: Rect, ox: number, below = false): El {
  const C = palette(), pad = 5, fs = 12;
  const t = new graphic.Text({ style: { text, fill: C.ink, font: `600 ${fs}px ${FONT}` }, silent: true } as object);
  const w = t.getBoundingRect().width + pad * 2, h = fs + pad * 2;
  const left = Math.max(rect.x - ox, Math.min(rect.x + rect.width - ox - w, x - w / 2));
  const top = below ? y : y - h;
  const g = new graphic.Group({ silent: true, z: 101 } as object);
  g.add(new graphic.Rect({ shape: { x: left, y: top, width: w, height: h, r: 4 }, style: { fill: C.panel, stroke: C.rule, lineWidth: 1 }, silent: true } as object));
  t.attr({ x: left + pad, y: top + pad });
  g.add(t);
  return g;
}
