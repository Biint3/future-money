// Handles under the event lines of the net worth chart: drag one to move the event (a purchase, a job
// change, retirement, a break's start or end, or the whole break). While dragging, a line and a label
// show where the event lands; on release the plan is re-run. A handle clicked without moving opens the
// event's panel. The handles are drawn straight on the chart's canvas (zrender), so redrawing the chart
// options never interrupts a drag. The event panel offers the same moves as buttons (keyboard, touch).
import { graphic, type ECharts } from 'echarts';
import { isoOf, type RunResult } from '../../engine';
import { edgeDay, moveEdges, type Edge } from '../eventMove';
import { eventText, pointAt } from './netWorth';
import { FONT, palette } from './theme';

export interface DragHandlers {
  /** Where an event would land with `edge` dropped on `iso`: the days to mark and a sentence. */
  preview(k: number, edge: Edge, iso: string): { days: number[]; text: string } | null;
  /** Move event k so that `edge` lands on `iso`. */
  commit(k: number, edge: Edge, iso: string): void;
  /** A handle clicked without moving: open event k. */
  open(k: number): void;
}

interface Grip { k: number; edge: Edge; idx: number; name: string }
interface Rect { x: number; y: number; width: number; height: number }
type El = InstanceType<typeof graphic.Group>;

const W = 12, H = 20, GAP = 26;
/** Hit targets: larger for fingers. */
const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
let HIT_W = 32, HIT_H = 32;

let cur: { chart: ECharts; res: RunResult; on: DragHandlers; layer: El | null; key: string; dragging: boolean } | null = null;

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
  cur = { chart, res, on, layer: null, key: '', dragging: false };
  redrawGrips();
}

/** Puts the handles where the lines are now (after zooming or resizing). Cheap when nothing moved. */
export function redrawGrips(): void {
  if (!cur || cur.dragging) return;
  const { chart, res } = cur, rect = plotRect(chart), P = res.points;
  if (!rect || !P.length) return;
  const C = palette();
  HIT_W = HIT_H = coarse() ? 44 : 32;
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
  for (const g of withSlot) layer.add(grip(g, g.x, rect.y + rect.height - H / 2 - 6 - g.slot * GAP, rect));
  onTop(layer, 100);
  chart.getZr().add(layer);
  cur.layer = layer;
}

function grip(g: Grip, x: number, y: number, rect: Rect): El {
  const C = palette(), span = g.edge === 'span', w = span ? W + 8 : W;
  const el = new graphic.Group({ x, y, draggable: true, cursor: span ? 'move' : 'ew-resize', z: 100 } as object);
  // a larger, invisible target than the pill, for fingers
  el.add(new graphic.Rect({ shape: { x: -HIT_W / 2, y: -HIT_H / 2, width: HIT_W, height: HIT_H }, style: { fill: 'rgba(0,0,0,0)' }, cursor: span ? 'move' : 'ew-resize' } as object));
  el.add(new graphic.Rect({ shape: { x: -w / 2, y: -H / 2, width: w, height: H, r: 4 }, style: { fill: C.panel, stroke: C.ink, lineWidth: 1.5 }, silent: true } as object));
  const bars = span ? [-4, 0, 4] : [-2, 2];
  for (const dx of bars) el.add(new graphic.Line({ shape: { x1: dx, y1: -5, x2: dx, y2: 5 }, style: { stroke: C.ink, lineWidth: 1.25 }, silent: true } as object));
  const tip = label(`${g.name}: drag to move`, 0, -H / 2 - 6, rect, x);
  tip.traverse(c => { (c as unknown as { z: number }).z = 102; });
  tip.hide();
  el.add(tip);
  // the chart's own tooltip would cover the hint
  el.on('mouseover', () => { if (!cur?.dragging) tip.show(); cur?.chart.dispatchAction({ type: 'hideTip' }); });
  el.on('mousemove', () => cur?.chart.dispatchAction({ type: 'hideTip' }));
  el.on('mouseout', () => tip.hide());

  let guide: El | null = null, target = '';
  const startX = x, startY = y, n = cur!.res.points.length;
  // the chart's tooltip is switched off while dragging: the guide's label says where the event lands
  const tipOn = (show: boolean) => { if (!cur) return; cur.chart.setOption({ tooltip: { show } }); if (!show) cur.chart.dispatchAction({ type: 'hideTip' }); };
  el.on('dragstart', () => { if (!cur) return; cur.dragging = true; tip.hide(); target = ''; tipOn(false); });
  el.on('drag', () => {
    if (!cur) return;
    el.y = startY; // horizontal only
    el.x = Math.max(rect.x, Math.min(rect.x + rect.width, el.x));
    const iso = cur.res.points[idxAt(cur.chart, el.x, n)].date;
    if (iso === target) return;
    target = iso;
    if (guide) cur.chart.getZr().remove(guide);
    const p = cur.on.preview(g.k, g.edge, iso);
    guide = p ? onTop(guideOf(cur.chart, cur.res, p.days, p.text, rect), 99) : null;
    if (guide) cur.chart.getZr().add(guide);
    cur.chart.dispatchAction({ type: 'hideTip' });
  });
  el.on('dragend', () => {
    if (!cur) return;
    const c = cur;
    if (guide) c.chart.getZr().remove(guide);
    c.dragging = false;
    tipOn(true);
    const moved = Math.abs(el.x - startX) > 3 && target;
    el.x = startX; el.y = startY;
    if (moved) c.on.commit(g.k, g.edge, target); else c.on.open(g.k);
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
  if (xs.length === 2) g.add(new graphic.Rect({ shape: { x: Math.min(...xs), y: rect.y, width: Math.abs(xs[1] - xs[0]), height: rect.height }, style: { fill: C.ink, opacity: 0.08 }, silent: true } as object));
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
